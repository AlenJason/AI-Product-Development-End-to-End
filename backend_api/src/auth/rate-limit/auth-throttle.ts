import { ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { RATE_LIMIT_CONFIG, type RateLimitConfig } from './rate-limit-config.js';
import { RateLimitService } from './rate-limit.service.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
// BRD 2.8.0. login:email+ip chỉ đếm khi sai và bị xoá khi đăng nhập đúng; khoá theo email+IP (không chỉ email) để
// kẻ xấu không khoá được tài khoản người khác.
const LIMITS = {
  login: { limit: 5, windowMs: 15 * MINUTE },
  loginIp: { limit: 30, windowMs: 15 * MINUTE },
  forgotIp: { limit: 10, windowMs: HOUR },
  resetIp: { limit: 20, windowMs: HOUR },
} as const;

export class TooManyAttemptsException extends HttpException {
  constructor(readonly retryAfterSeconds: number) {
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Bạn thử quá nhiều lần. Vui lòng thử lại sau ${Math.max(1, Math.ceil(retryAfterSeconds / 60))} phút.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

// Thêm header Retry-After cho 429.
@Catch(TooManyAttemptsException)
export class TooManyAttemptsFilter implements ExceptionFilter {
  catch(exception: TooManyAttemptsException, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    res.status(exception.getStatus()).setHeader('Retry-After', String(exception.retryAfterSeconds)).json(exception.getResponse());
  }
}

@Injectable()
export class AuthThrottle {
  constructor(
    private readonly limiter: RateLimitService,
    @Inject(RATE_LIMIT_CONFIG) private readonly config: RateLimitConfig,
  ) {}

  async beforeLogin(email: string, ip: string): Promise<void> {
    await this.ensure(this.loginKey(email, ip), LIMITS.login);
    await this.ensure(`login-ip:${ip}`, LIMITS.loginIp);
  }

  async failedLogin(email: string, ip: string): Promise<void> {
    if (!this.config.enabled) return;
    await this.limiter.hit(this.loginKey(email, ip), LIMITS.login.limit, LIMITS.login.windowMs);
    await this.limiter.hit(`login-ip:${ip}`, LIMITS.loginIp.limit, LIMITS.loginIp.windowMs);
  }

  async succeededLogin(email: string, ip: string): Promise<void> {
    if (!this.config.enabled) return;
    await this.limiter.reset(this.loginKey(email, ip));
  }

  // Mọi request gửi mã đều tính (chặn spam email tới nhiều địa chỉ).
  async beforeForgot(ip: string): Promise<void> {
    if (!this.config.enabled) return;
    const { allowed, retryAfterSeconds } = await this.limiter.hit(`forgot-ip:${ip}`, LIMITS.forgotIp.limit, LIMITS.forgotIp.windowMs);
    if (!allowed) throw new TooManyAttemptsException(retryAfterSeconds);
  }

  async beforeReset(ip: string): Promise<void> {
    await this.ensure(`reset-ip:${ip}`, LIMITS.resetIp);
  }

  async failedReset(ip: string): Promise<void> {
    if (!this.config.enabled) return;
    await this.limiter.hit(`reset-ip:${ip}`, LIMITS.resetIp.limit, LIMITS.resetIp.windowMs);
  }

  private loginKey(email: string, ip: string): string {
    return `login:${email.trim().toLowerCase()}|${ip}`;
  }

  private async ensure(key: string, { limit, windowMs }: { limit: number; windowMs: number }): Promise<void> {
    if (!this.config.enabled) return;
    const { allowed, retryAfterSeconds } = await this.limiter.peek(key, limit, windowMs);
    if (!allowed) throw new TooManyAttemptsException(retryAfterSeconds);
  }
}
