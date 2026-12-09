import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, MoreThan, type Repository } from 'typeorm';
import { PasswordResetCode } from '../../database/entities/password-reset-code.entity.js';
import { User } from '../../database/entities/user.entity.js';
import { AUTH_CONFIG, type AuthConfig } from '../auth-config.js';
import { hashPassword } from '../password.util.js';
import { MAIL_CONFIG, type MailConfig } from './mail-config.js';
import { MailSender } from './mail-sender.js';

// Token DI cho đồng hồ và bộ sinh mã — test thay bằng bản tất định.
export const CLOCK = Symbol('CLOCK');
export const OTP_GENERATOR = Symbol('OTP_GENERATOR');
export const randomOtp = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

export const RESEND_AFTER_SECONDS = 60;
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODES_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const HOUR_MS = 60 * 60 * 1000;
// Email không tồn tại vẫn chạy một phép HMAC để thời gian phản hồi gần giống email có thật.
const DUMMY_USER_ID = '00000000-0000-0000-0000-000000000000';

export const PASSWORD_RESET_DISABLED = 'Chức năng quên mật khẩu tạm chưa khả dụng.';
export const INVALID_CODE = 'Mã xác nhận không đúng hoặc đã hết hạn.';

// Quên mật khẩu bằng mã OTP 6 số qua email (BRD FR-6). Không lộ email nào đã đăng ký; không ghi log email hay mã.
@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(PasswordResetCode) private readonly codes: Repository<PasswordResetCode>,
    private readonly mail: MailSender,
    @Inject(MAIL_CONFIG) private readonly mailConfig: MailConfig,
    @Inject(AUTH_CONFIG) private readonly auth: AuthConfig,
    @Inject(CLOCK) private readonly now: () => Date,
    @Inject(OTP_GENERATOR) private readonly randomCode: () => string,
  ) {}

  get enabled(): boolean {
    return this.mailConfig.mode !== 'disabled';
  }

  // Gửi mã nếu email có tài khoản. Chờ gửi lại / quá số mã trong giờ → im lặng không gửi (người gọi luôn nhận 200).
  async requestCode(rawEmail: string): Promise<void> {
    if (!this.enabled) throw new ServiceUnavailableException(PASSWORD_RESET_DISABLED);
    const email = normalizeEmail(rawEmail);
    const user = await this.users.findOneBy({ email });
    if (!user) {
      this.hash(DUMMY_USER_ID, '000000');
      return;
    }
    const now = this.now();
    const latest = await this.codes.findOne({ where: { user_id: user.id }, order: { created_at: 'DESC' } });
    if (latest && now.getTime() - latest.created_at.getTime() < RESEND_AFTER_SECONDS * 1000) return;
    const recent = await this.codes.countBy({ user_id: user.id, created_at: MoreThan(new Date(now.getTime() - HOUR_MS)) });
    if (recent >= MAX_CODES_PER_HOUR) return;

    await this.codes.update({ user_id: user.id, consumed_at: IsNull() }, { consumed_at: now });
    const code = this.randomCode();
    const row = await this.codes.save(
      this.codes.create({
        user_id: user.id,
        code_hash: this.hash(user.id, code),
        expires_at: new Date(now.getTime() + CODE_TTL_MS),
        attempts: 0,
        consumed_at: null,
        created_at: now,
      }),
    );
    try {
      await this.mail.sendResetCode(email, code);
    } catch {
      await this.codes.delete({ id: row.id });
      this.logger.error('Gửi email đặt lại mật khẩu thất bại');
      throw new ServiceUnavailableException(PASSWORD_RESET_DISABLED);
    }
  }

  // Mã đúng → đổi mật khẩu, mã hết hiệu lực, trả user để cấp JWT. Mọi trường hợp sai → cùng một câu 400.
  async resetPassword(rawEmail: string, code: string, newPassword: string): Promise<User> {
    const email = normalizeEmail(rawEmail);
    const user = await this.users.findOneBy({ email });
    if (!user) {
      this.hash(DUMMY_USER_ID, code);
      throw new BadRequestException(INVALID_CODE);
    }
    const now = this.now();
    const row = await this.codes.findOne({
      where: { user_id: user.id, consumed_at: IsNull() },
      order: { created_at: 'DESC' },
    });
    if (!row || row.expires_at.getTime() <= now.getTime()) {
      throw new BadRequestException(INVALID_CODE);
    }
    // Tính lượt thử TRƯỚC khi so mã, bằng một câu UPDATE có điều kiện: nhiều request song song không thể cùng
    // đọc thấy "còn lượt" rồi thử quá 5 lần.
    const claimed = await this.codes
      .createQueryBuilder()
      .update(PasswordResetCode)
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND attempts < :max AND consumed_at IS NULL', { id: row.id, max: MAX_ATTEMPTS })
      .execute();
    if (!claimed.affected) throw new BadRequestException(INVALID_CODE);
    const expected = Buffer.from(row.code_hash, 'hex');
    const actual = Buffer.from(this.hash(user.id, code), 'hex');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      throw new BadRequestException(INVALID_CODE);
    }
    // Đánh dấu đã dùng cũng có điều kiện: hai request đúng mã cùng lúc thì chỉ một request đổi được mật khẩu.
    const consumed = await this.codes.update({ id: row.id, consumed_at: IsNull() }, { consumed_at: now });
    if (!consumed.affected) throw new BadRequestException(INVALID_CODE);
    await this.users.update({ id: user.id }, { password_hash: hashPassword(newPassword) });
    return user;
  }

  private hash(userId: string, code: string): string {
    return createHmac('sha256', this.auth.jwtSecret).update(`${userId}:${code}`).digest('hex');
  }
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
