import request from 'supertest';
import { createTestApp, loginMock, type TestApp } from './test-app.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe('Đăng nhập & tài khoản (e2e, AUTH_MODE=mock, DB trong RAM)', () => {
  let testApp: TestApp;
  const http = () => request(testApp.app.getHttpServer());

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(async () => {
    await testApp.close();
  });

  it('logs in with a mock token and returns the same account next time', async () => {
    const first = await loginMock(testApp, 'an@vku.edu.vn');
    expect(first.user).toEqual({ id: expect.stringMatching(UUID), email: 'an@vku.edu.vn', name: 'an' });
    expect(first.access_token.split('.')).toHaveLength(3);
    const second = await loginMock(testApp, 'AN@vku.edu.vn');
    expect(second.user.id).toBe(first.user.id);
  });

  it.each([
    [400, 'without id_token', {}],
    [400, 'with a non-string id_token', { id_token: 123 }],
    [401, 'with a token that is not "mock:<email>"', { id_token: 'an@vku.edu.vn' }],
  ])('answers %i to a login %s', async (status, _label, payload) => {
    await http().post('/api/v1/auth/google').send(payload).expect(status);
  });

  it('deletes the account; the old token stops working and the next login is a new account', async () => {
    const { access_token, user } = await loginMock(testApp, 'xoa@vku.edu.vn');
    await http().delete('/api/v1/me').set('Authorization', `Bearer ${access_token}`).expect(204);
    await http().delete('/api/v1/me').set('Authorization', `Bearer ${access_token}`).expect(401);
    const again = await loginMock(testApp, 'xoa@vku.edu.vn');
    expect(again.user.id).not.toBe(user.id);
  });

  it.each([
    ['no header', undefined],
    ['a malformed header', 'Token abc'],
    ['a token that is not a JWT', 'Bearer not-a-jwt'],
  ])('refuses to delete an account with %s', async (_label, header) => {
    const req = http().delete('/api/v1/me');
    if (header) req.set('Authorization', header);
    await req.expect(401);
  });

  it('documents login and account deletion in Swagger with bearer auth', async () => {
    const { body } = await http().get('/docs-json').expect(200);
    expect(Object.keys(body.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/auth/google',
        '/api/v1/auth/register',
        '/api/v1/auth/login',
        '/api/v1/auth/change-password',
        '/api/v1/me',
      ]),
    );
    expect(body.components.securitySchemes).toHaveProperty('bearer');
  });

  it('registers, logs in with password, rejects wrong password, and changes password', async () => {
    const reg = await http()
      .post('/api/v1/auth/register')
      .send({ email: 'Minh@VKU.edu.vn', name: 'Công Minh', password: 'secret123' })
      .expect(200);
    expect(reg.body.user).toEqual({
      id: expect.stringMatching(UUID),
      email: 'minh@vku.edu.vn',
      name: 'Công Minh',
    });

    await http()
      .post('/api/v1/auth/register')
      .send({ email: 'minh@vku.edu.vn', name: 'Trùng', password: 'secret123' })
      .expect(409);

    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'minh@vku.edu.vn', password: 'wrong' })
      .expect(401);

    const logged = await http()
      .post('/api/v1/auth/login')
      .send({ email: 'minh@vku.edu.vn', password: 'secret123' })
      .expect(200);
    expect(logged.body.user.id).toBe(reg.body.user.id);

    await http()
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${logged.body.access_token}`)
      .send({ current_password: 'wrong', new_password: 'newpassword99' })
      // 400, không phải 401: app coi mọi 401 kèm token là hết phiên và đăng xuất người dùng.
      .expect(400)
      .expect((res) => expect(res.body.message).toBe('Mật khẩu hiện tại không đúng.'));

    await http()
      .post('/api/v1/auth/change-password')
      .set('Authorization', `Bearer ${logged.body.access_token}`)
      .send({ current_password: 'secret123', new_password: 'newpassword99' })
      .expect(200);

    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'minh@vku.edu.vn', password: 'secret123' })
      .expect(401);

    await http()
      .post('/api/v1/auth/login')
      .send({ email: 'minh@vku.edu.vn', password: 'newpassword99' })
      .expect(200);
  });

  it('saves and retrieves physical profile, stripping sensitive restrictions', async () => {
    const { access_token } = await loginMock(testApp, 'profile-test@vku.edu.vn');
    const initial = await http()
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${access_token}`)
      .expect(200);
    expect(initial.body).toEqual({ profile: null });

    const update = await http()
      .put('/api/v1/me/profile')
      .set('Authorization', `Bearer ${access_token}`)
      .send({
        age: 25,
        gender: 'male',
        height_cm: 175,
        weight_kg: 70,
        activity_level: 'moderate',
        goal: 'maintain',
        restrictions: { allergies: 'Đậu phộng' }, // sensitive, should be stripped!
      })
      .expect(200);

    expect(update.body.success).toBe(true);
    expect(update.body.profile).toEqual({
      age: 25,
      gender: 'male',
      height_cm: 175,
      weight_kg: 70,
      activity_level: 'moderate',
      goal: 'maintain',
    });
    expect(update.body.profile.restrictions).toBeUndefined();

    const retrieved = await http()
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${access_token}`)
      .expect(200);
    expect(retrieved.body.profile).toEqual(update.body.profile);
  });
});

describe('Cấu hình đăng nhập lúc khởi động (e2e)', () => {
  it('refuses to start in production without JWT_SECRET', async () => {
    await expect(createTestApp({ NODE_ENV: 'production' })).rejects.toThrow(/JWT_SECRET/);
  });

  it('production + mock: auth/google is 404 and mock:<email> cannot take over an account', async () => {
    const testApp = await createTestApp({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) });
    try {
      const server = testApp.app.getHttpServer();
      await request(server)
        .post('/api/v1/auth/register')
        .send({ email: 'victim@vku.edu.vn', name: 'Victim', password: 'secret123' })
        .expect(200);
      const res = await request(server)
        .post('/api/v1/auth/google')
        .send({ id_token: 'mock:victim@vku.edu.vn' })
        .expect(404);
      expect(res.body.access_token).toBeUndefined();
      const health = await request(server).get('/health').expect(200);
      expect(health.body.google_login).toBe('disabled');
    } finally {
      await testApp.close();
    }
  });

  it('dev mock mode still accepts mock:<email> and reports google_login=mock', async () => {
    const testApp = await createTestApp();
    try {
      await loginMock(testApp, 'dev@vku.edu.vn');
      const health = await request(testApp.app.getHttpServer()).get('/health').expect(200);
      expect(health.body.google_login).toBe('mock');
    } finally {
      await testApp.close();
    }
  });

  it('refuses to start in google mode without GOOGLE_CLIENT_ID', async () => {
    await expect(createTestApp({ AUTH_MODE: 'google', JWT_SECRET: 'x'.repeat(32) })).rejects.toThrow(
      /GOOGLE_CLIENT_ID/,
    );
  });
});
