import request from 'supertest';
import { MailSender } from '../src/auth/password-reset/mail-sender.js';
import { createTestApp, type TestApp } from './test-app.js';

class FakeMailSender extends MailSender {
  sent: { to: string; code: string }[] = [];
  async sendResetCode(to: string, code: string): Promise<void> {
    this.sent.push({ to, code });
  }
}

const FORGOT_MESSAGE = 'Nếu email đã đăng ký, mã xác nhận đã được gửi.';

describe('Quên mật khẩu bằng OTP (e2e, mail giả)', () => {
  let testApp: TestApp;
  let mail: FakeMailSender;
  const http = () => request(testApp.app.getHttpServer());

  beforeEach(async () => {
    mail = new FakeMailSender();
    testApp = await createTestApp({}, (builder) => builder.overrideProvider(MailSender).useValue(mail));
    await http()
      .post('/api/v1/auth/register')
      .send({ email: 'minh@vku.edu.vn', name: 'Minh', password: 'oldpass1' })
      .expect(200);
  });
  afterEach(async () => {
    await testApp.close();
  });

  it('sends a code, resets the password and signs the user in', async () => {
    const forgot = await http().post('/api/v1/auth/password/forgot').send({ email: 'Minh@VKU.edu.vn' }).expect(200);
    expect(forgot.body).toEqual({ message: FORGOT_MESSAGE, resend_after_seconds: 60 });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0].to).toBe('minh@vku.edu.vn');
    expect(mail.sent[0].code).toMatch(/^\d{6}$/);

    const reset = await http()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'minh@vku.edu.vn', code: mail.sent[0].code, new_password: 'newpass1' })
      .expect(200);
    expect(reset.body.access_token).toEqual(expect.any(String));
    expect(reset.body.user.email).toBe('minh@vku.edu.vn');

    await http().post('/api/v1/auth/login').send({ email: 'minh@vku.edu.vn', password: 'newpass1' }).expect(200);
    await http().post('/api/v1/auth/login').send({ email: 'minh@vku.edu.vn', password: 'oldpass1' }).expect(401);
  });

  it('answers an unknown email exactly like a known one', async () => {
    const res = await http().post('/api/v1/auth/password/forgot').send({ email: 'nobody@vku.edu.vn' }).expect(200);
    expect(res.body).toEqual({ message: FORGOT_MESSAGE, resend_after_seconds: 60 });
    expect(mail.sent).toEqual([]);
  });

  it('rejects malformed codes in the DTO without using up an attempt', async () => {
    await http().post('/api/v1/auth/password/forgot').send({ email: 'minh@vku.edu.vn' }).expect(200);
    for (const code of ['12 34 56', 'abc123', '1234567']) {
      const res = await http()
        .post('/api/v1/auth/password/reset')
        .send({ email: 'minh@vku.edu.vn', code, new_password: 'newpass1' })
        .expect(400);
      expect(JSON.stringify(res.body.message)).toContain('6 chữ số');
    }
    for (let i = 0; i < 4; i++) {
      await http()
        .post('/api/v1/auth/password/reset')
        .send({ email: 'minh@vku.edu.vn', code: '000000', new_password: 'newpass1' })
        .expect(400);
    }
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'minh@vku.edu.vn', code: mail.sent[0].code, new_password: 'newpass1' })
      .expect(200);
  });

  it('gives one generic message for a wrong code', async () => {
    await http().post('/api/v1/auth/password/forgot').send({ email: 'minh@vku.edu.vn' }).expect(200);
    const res = await http()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'minh@vku.edu.vn', code: mail.sent[0].code === '000000' ? '111111' : '000000', new_password: 'newpass1' })
      .expect(400);
    expect(res.body.message).toBe('Mã xác nhận không đúng hoặc đã hết hạn.');
  });

  it('enforces the register password rules on the new password', async () => {
    await http().post('/api/v1/auth/password/forgot').send({ email: 'minh@vku.edu.vn' }).expect(200);
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'minh@vku.edu.vn', code: mail.sent[0].code, new_password: '123' })
      .expect(400);
  });

  it('reports password_reset in /health', async () => {
    const res = await http().get('/health').expect(200);
    expect(res.body.password_reset).toBe('enabled');
  });
});

describe('Quên mật khẩu khi production chưa cấu hình mail (e2e)', () => {
  it('returns 503 and /health says disabled', async () => {
    const testApp = await createTestApp({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) });
    try {
      const server = testApp.app.getHttpServer();
      const res = await request(server).post('/api/v1/auth/password/forgot').send({ email: 'a@vku.edu.vn' }).expect(503);
      expect(res.body.message).toBe('Chức năng quên mật khẩu tạm chưa khả dụng.');
      expect((await request(server).get('/health').expect(200)).body.password_reset).toBe('disabled');
    } finally {
      await testApp.close();
    }
  });
});
