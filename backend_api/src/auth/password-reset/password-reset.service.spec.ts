import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { createMemoryDataSource } from '../../../test/memory-data-source.js';
import { PasswordResetCode } from '../../database/entities/password-reset-code.entity.js';
import { User } from '../../database/entities/user.entity.js';
import type { AuthConfig } from '../auth-config.js';
import { hashPassword, verifyPassword } from '../password.util.js';
import type { MailConfig } from './mail-config.js';
import { MailSender } from './mail-sender.js';
import { PasswordResetService } from './password-reset.service.js';

class FakeMailSender extends MailSender {
  sent: { to: string; code: string }[] = [];
  fail = false;
  // Giữ email "đang gửi" mãi (giả lập Brevo chậm) để kiểm tra requestCode không chờ gửi xong.
  hang = false;
  async sendResetCode(to: string, code: string): Promise<void> {
    this.sent.push({ to, code });
    if (this.hang) return new Promise(() => {});
    if (this.fail) throw new Error('Brevo trả HTTP 500');
  }
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;

describe('PasswordResetService', () => {
  let ds: DataSource;
  let mail: FakeMailSender;
  let t: Date;
  let next: number;
  const build = (mailConfig: MailConfig = { mode: 'log' }) =>
    new PasswordResetService(
      ds.getRepository(User),
      ds.getRepository(PasswordResetCode),
      mail,
      mailConfig,
      { jwtSecret: 'x'.repeat(32) } as AuthConfig,
      () => t,
      () => String(next++).padStart(6, '0'),
    );
  const advance = (ms: number) => {
    t = new Date(t.getTime() + ms);
  };
  const addUser = (email: string, password: string | null = 'oldpass1') =>
    ds.getRepository(User).save({ email, name: 'Minh', password_hash: password ? hashPassword(password) : null });

  beforeEach(async () => {
    ds = await createMemoryDataSource();
    mail = new FakeMailSender();
    t = new Date('2026-12-09T00:00:00Z');
    next = 123456;
  });
  afterEach(async () => {
    await ds.destroy();
  });

  it('does nothing for an unknown email (no mail, no error)', async () => {
    await build().requestCode('nobody@vku.edu.vn');
    expect(mail.sent).toEqual([]);
  });

  it('normalises the email before looking up the account', async () => {
    await addUser('minh@vku.edu.vn');
    await build().requestCode('  Minh@VKU.edu.vn ');
    expect(mail.sent).toEqual([{ to: 'minh@vku.edu.vn', code: '123456' }]);
  });

  it('does not resend within 60 s; a later code replaces the old one', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    advance(30 * SECOND);
    await service.requestCode('minh@vku.edu.vn');
    expect(mail.sent).toHaveLength(1);
    advance(31 * SECOND);
    await service.requestCode('minh@vku.edu.vn');
    expect(mail.sent.map((m) => m.code)).toEqual(['123456', '123457']);
    await expect(service.resetPassword('minh@vku.edu.vn', '123456', 'newpass1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await service.resetPassword('minh@vku.edu.vn', '123457', 'newpass1');
  });

  it('sends at most 5 codes per hour', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    for (let i = 0; i < 6; i++) {
      await service.requestCode('minh@vku.edu.vn');
      advance(61 * SECOND);
    }
    expect(mail.sent).toHaveLength(5);
  });

  it('resets the password with the right code, and the code works only once', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    const user = await service.resetPassword(' MINH@vku.edu.vn', '123456', 'newpass1');
    expect(user.email).toBe('minh@vku.edu.vn');
    const saved = await ds.getRepository(User).findOneByOrFail({ email: 'minh@vku.edu.vn' });
    expect(verifyPassword('newpass1', saved.password_hash!)).toBe(true);
    expect(verifyPassword('oldpass1', saved.password_hash!)).toBe(false);
    await expect(service.resetPassword('minh@vku.edu.vn', '123456', 'another1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects an expired code', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    advance(10 * MINUTE + SECOND);
    await expect(service.resetPassword('minh@vku.edu.vn', '123456', 'newpass1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('burns the code after 5 wrong attempts', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    for (let i = 0; i < 5; i++) {
      await expect(service.resetPassword('minh@vku.edu.vn', '000000', 'newpass1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    await expect(service.resetPassword('minh@vku.edu.vn', '123456', 'newpass1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('counts attempts atomically: a burst of parallel guesses cannot exceed 5 tries', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    const guesses = [...Array.from({ length: 9 }, () => '000000'), '123456'];
    const results = await Promise.allSettled(guesses.map((code) => service.resetPassword('minh@vku.edu.vn', code, 'newpass1')));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(0);
  });

  it('a code can be redeemed only once even by two parallel requests', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await service.requestCode('minh@vku.edu.vn');
    const results = await Promise.allSettled([
      service.resetPassword('minh@vku.edu.vn', '123456', 'first111'),
      service.resetPassword('minh@vku.edu.vn', '123456', 'second22'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('lets a Google-only account (no password) set its first password', async () => {
    await addUser('google@vku.edu.vn', null);
    const service = build();
    await service.requestCode('google@vku.edu.vn');
    await service.resetPassword('google@vku.edu.vn', '123456', 'firstpass1');
    const saved = await ds.getRepository(User).findOneByOrFail({ email: 'google@vku.edu.vn' });
    expect(verifyPassword('firstpass1', saved.password_hash!)).toBe(true);
  });

  it('does not wait for the mail: a slow provider cannot reveal which emails have accounts', async () => {
    await addUser('minh@vku.edu.vn');
    mail.hang = true;
    const outcome = await Promise.race([
      build().requestCode('minh@vku.edu.vn').then(() => 'answered'),
      new Promise((resolve) => setTimeout(() => resolve('still waiting'), 200)),
    ]);
    expect(outcome).toBe('answered');
    expect(mail.sent).toHaveLength(1);
  });

  it('drops the code (without failing the request) when the mail cannot be sent', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    mail.fail = true;
    await service.requestCode('minh@vku.edu.vn');
    await vi.waitFor(async () => expect(await ds.getRepository(PasswordResetCode).count()).toBe(0));
    await expect(service.resetPassword('minh@vku.edu.vn', '123456', 'newpass1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('two requests at the same instant send only one code (atomic 60 s cooldown)', async () => {
    await addUser('minh@vku.edu.vn');
    const service = build();
    await Promise.all([service.requestCode('minh@vku.edu.vn'), service.requestCode('minh@vku.edu.vn')]);
    expect(mail.sent).toHaveLength(1);
    expect(await ds.getRepository(PasswordResetCode).count()).toBe(1);
  });

  it('returns 503 for every email when mail is disabled', async () => {
    const service = build({ mode: 'disabled' });
    expect(service.enabled).toBe(false);
    await expect(service.requestCode('nobody@vku.edu.vn')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('stores only a hash of the code', async () => {
    await addUser('minh@vku.edu.vn');
    await build().requestCode('minh@vku.edu.vn');
    const [row] = await ds.getRepository(PasswordResetCode).find();
    expect(row.code_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.code_hash).not.toContain('123456');
  });

  it('deleting the user deletes their codes', async () => {
    const user = await addUser('minh@vku.edu.vn');
    await build().requestCode('minh@vku.edu.vn');
    await ds.getRepository(User).delete({ id: user.id });
    expect(await ds.getRepository(PasswordResetCode).count()).toBe(0);
  });
});
