import request from 'supertest';
import { MailSender } from '../src/auth/password-reset/mail-sender.js';
import { createTestApp, type TestApp } from './test-app.js';

class SilentMail extends MailSender {
  async sendResetCode(): Promise<void> {}
}

const TOO_MANY = /^Bạn thử quá nhiều lần\. Vui lòng thử lại sau \d+ phút\.$/;

// Mỗi lần đăng nhập chạy scrypt (tốn CPU) + MySQL: dưới tải (CI, cả bộ e2e song song) một test có lúc quá 5 s mặc định.
describe('Giới hạn đăng nhập sai và gửi mã (e2e, RATE_LIMIT_AUTH bật)', { timeout: 30_000 }, () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());
  const login = (email: string, password: string, ip?: string) => {
    const req = http().post('/api/v1/auth/login');
    if (ip) req.set('X-Forwarded-For', ip);
    return req.send({ email, password });
  };

  beforeEach(async () => {
    testApp = await createTestApp({ RATE_LIMIT_AUTH: '', TRUST_PROXY_HOPS: '1' }, (b) =>
      b.overrideProvider(MailSender).useValue(new SilentMail()),
    );
    await http()
      .post('/api/v1/auth/register')
      .send({ email: 'minh@vku.edu.vn', name: 'Minh', password: 'secret123' })
      .expect(200);
  });
  afterEach(async () => {
    await testApp.close();
  });

  it('sai 5 lần → lần 6 bị 429 kể cả mật khẩu đúng, có Retry-After và câu tiếng Việt', async () => {
    for (let i = 0; i < 5; i++) await login('minh@vku.edu.vn', 'wrong-pass', '203.0.113.7').expect(401);
    const res = await login('minh@vku.edu.vn', 'secret123', '203.0.113.7').expect(429);
    expect(res.body.message).toMatch(TOO_MANY);
    expect(res.body.statusCode).toBe(429);
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  // Khoảng trắng đầu/cuối bị DTO từ chối (400) trước khi tới bộ đếm; app tự cắt khoảng trắng trước khi gửi.
  it('bắn nhiều lần sai cùng lúc không vượt được giới hạn 5 lần', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => login('minh@vku.edu.vn', 'wrong', '203.0.113.7').then((r) => r.status)),
    );
    expect(results.filter((status) => status === 401).length).toBeLessThanOrEqual(5);
    expect(results.filter((status) => status === 429).length).toBeGreaterThanOrEqual(15);
  });

  it('nhập mã đặt lại sai cùng lúc không vượt được giới hạn 20 lần', async () => {
    const results = await Promise.all(
      Array.from({ length: 40 }, () =>
        http()
          .post('/api/v1/auth/password/reset')
          .set('X-Forwarded-For', '203.0.113.7')
          .send({ email: 'minh@vku.edu.vn', code: '000000', new_password: 'newpass1' })
          .then((r) => r.status),
      ),
    );
    expect(results.filter((status) => status === 400).length).toBeLessThanOrEqual(20);
  });

  it('email khác hoa/thường dùng chung một bộ đếm', async () => {
    for (let i = 0; i < 5; i++) await login(i % 2 ? 'Minh@VKU.edu.vn' : 'minh@vku.edu.vn', 'wrong', '203.0.113.7').expect(401);
    await login('MINH@vku.edu.vn', 'secret123', '203.0.113.7').expect(429);
  });

  it('sai 4 lần rồi đúng thì bộ đếm về 0: sai thêm 4 lần vẫn chưa bị chặn', async () => {
    for (let i = 0; i < 4; i++) await login('minh@vku.edu.vn', 'wrong', '203.0.113.7').expect(401);
    await login('minh@vku.edu.vn', 'secret123', '203.0.113.7').expect(200);
    for (let i = 0; i < 4; i++) await login('minh@vku.edu.vn', 'wrong', '203.0.113.7').expect(401);
    await login('minh@vku.edu.vn', 'secret123', '203.0.113.7').expect(200);
  });

  it('kẻ xấu ở IP khác không khoá được tài khoản của người dùng thật', async () => {
    for (let i = 0; i < 6; i++) await login('minh@vku.edu.vn', 'wrong', '198.51.100.9');
    await login('minh@vku.edu.vn', 'secret123', '203.0.113.7').expect(200);
  });

  it('một IP dò nhiều tài khoản: 30 lần sai → bị chặn với mọi email', async () => {
    for (let i = 0; i < 30; i++) await login(`nguoi${i}@vku.edu.vn`, 'wrong', '198.51.100.9').expect(401);
    await login('minh@vku.edu.vn', 'secret123', '198.51.100.9').expect(429);
  });

  it('gửi mã quên mật khẩu: tối đa 10 lần/giờ mỗi IP', async () => {
    for (let i = 0; i < 10; i++) {
      await http().post('/api/v1/auth/password/forgot').set('X-Forwarded-For', '203.0.113.7').send({ email: `x${i}@vku.edu.vn` }).expect(200);
    }
    const res = await http()
      .post('/api/v1/auth/password/forgot')
      .set('X-Forwarded-For', '203.0.113.7')
      .send({ email: 'minh@vku.edu.vn' })
      .expect(429);
    expect(res.body.message).toMatch(TOO_MANY);
  });

  it('nhập mã đặt lại sai: tối đa 20 lần/giờ mỗi IP', async () => {
    const reset = () =>
      http()
        .post('/api/v1/auth/password/reset')
        .set('X-Forwarded-For', '203.0.113.7')
        .send({ email: 'minh@vku.edu.vn', code: '000000', new_password: 'newpass1' });
    for (let i = 0; i < 20; i++) await reset().expect(400);
    await reset().expect(429);
  });
});
