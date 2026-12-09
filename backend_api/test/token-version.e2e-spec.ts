import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { MailSender } from '../src/auth/password-reset/mail-sender.js';
import { User } from '../src/database/entities/user.entity.js';
import { createTestApp, type TestApp } from './test-app.js';

class FakeMailSender extends MailSender {
  sent: { to: string; code: string }[] = [];
  async sendResetCode(to: string, code: string): Promise<void> {
    this.sent.push({ to, code });
  }
}

const REVOKED = 'Phiên đăng nhập đã hết hiệu lực vì mật khẩu vừa thay đổi, vui lòng đăng nhập lại.';

describe('Đổi / đặt lại mật khẩu thu hồi mọi phiên cũ (e2e)', () => {
  let testApp: TestApp;
  let mail: FakeMailSender;
  const http = () => request(testApp.app.getHttpServer());
  const profile = (token: string) => http().get('/api/v1/me/profile').set('Authorization', `Bearer ${token}`);

  beforeEach(async () => {
    mail = new FakeMailSender();
    testApp = await createTestApp({}, (builder) => builder.overrideProvider(MailSender).useValue(mail));
  });
  afterEach(async () => {
    await testApp.close();
  });

  const register = async () =>
    (await http().post('/api/v1/auth/register').send({ email: 'minh@vku.edu.vn', name: 'Minh', password: 'oldpass1' }).expect(200))
      .body.access_token as string;
  const login = async (password: string) =>
    (await http().post('/api/v1/auth/login').send({ email: 'minh@vku.edu.vn', password }).expect(200)).body
      .access_token as string;

  it('đổi mật khẩu: token cũ trên máy khác bị từ chối, máy vừa đổi dùng token mới', async () => {
    const phoneA = await register();
    const phoneB = await login('oldpass1');
    const res = await http()
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${phoneA}`)
      .send({ current_password: 'oldpass1', new_password: 'newpass1' })
      .expect(200);
    expect(res.body.message).toBe('Đổi mật khẩu thành công.');
    expect(res.body.user.email).toBe('minh@vku.edu.vn');
    const fresh = res.body.access_token as string;

    expect((await profile(phoneB).expect(401)).body.message).toBe(REVOKED);
    expect((await profile(phoneA).expect(401)).body.message).toBe(REVOKED);
    await profile(fresh).expect(200);
  });

  it('đặt lại mật khẩu bằng OTP: token cũ bị từ chối, token từ reset dùng được', async () => {
    const old = await register();
    await http().post('/api/v1/auth/password/forgot').send({ email: 'minh@vku.edu.vn' }).expect(200);
    const reset = await http()
      .post('/api/v1/auth/password/reset')
      .send({ email: 'minh@vku.edu.vn', code: mail.sent[0].code, new_password: 'newpass1' })
      .expect(200);
    await profile(old).expect(401);
    await profile(reset.body.access_token as string).expect(200);
  });

  it('token phát hành trước bản này (không có ver) vẫn dùng được khi chưa đổi mật khẩu', async () => {
    await register();
    const user = await testApp.app.get(DataSource).getRepository(User).findOneByOrFail({ email: 'minh@vku.edu.vn' });
    const legacy = await testApp.app.get(JwtService).signAsync({ sub: user.id });
    await profile(legacy).expect(200);
  });
});
