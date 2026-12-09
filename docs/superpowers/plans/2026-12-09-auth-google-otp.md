# Vá đăng nhập giả, Google Sign-In, Quên mật khẩu OTP — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đóng lỗ `mock:<email>` trên production, thêm Google Sign-In thật và "Quên mật khẩu" bằng OTP email, đưa CI về xanh, cập nhật tài liệu, mở PR vào `main` — mọi thứ trừ bước deploy.

**Architecture:** Backend NestJS: `resolveAuthConfig()` tính thêm `googleLogin` (`enabled`/`mock`/`disabled`) để production không bao giờ dùng verifier giả; module con `src/auth/password-reset/` (entity `PasswordResetCode`, `PasswordResetService`, `MailSender` trừu tượng với bản `log`/`brevo`). Flutter: `GoogleAuth` (chuyển từ nhánh `Thien-Source`) cắm vào `AuthProvider`; `ForgotPasswordSheet` 2 bước; `/health` báo tính năng nào đang bật.

**Tech Stack:** NestJS 12 ESM + TypeORM (SQLite migrations, MySQL `synchronize`), vitest + supertest; Flutter 3.47 + provider + `google_sign_in` 7.x; Brevo Transactional Email HTTP API qua `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-09-auth-google-otp-design.md`

## Global Constraints

- Câu hiển thị cho người dùng, comment và commit bằng tiếng Việt (commit không dấu như lịch sử main).
- Relative import trong backend có đuôi `.js`.
- Không ghi log email, mã OTP, token hay mật khẩu trên production; `MAIL_MODE=log` chỉ được in mã khi `NODE_ENV !== 'production'`.
- OTP: 6 chữ số `crypto.randomInt`, hết hạn 10 phút, tối đa 5 lần sai, gửi lại sau ≥ 60 s, tối đa 5 mã/giờ/user, lưu HMAC-SHA256(`JWT_SECRET`, `${user_id}:${code}`).
- `/forgot` luôn 200 với cùng câu khi tính năng bật; 503 `'Chức năng quên mật khẩu tạm chưa khả dụng.'` khi tắt hoặc gửi mail lỗi.
- `/reset` sai/hết hạn/hết lượt → 400 `'Mã xác nhận không đúng hoặc đã hết hạn.'`.
- `POST /api/v1/auth/google` khi `googleLogin === 'disabled'` → 404 `'Đăng nhập Google chưa được bật trên máy chủ này.'`.
- Production bắt buộc `JWT_SECRET` ≥ 32 ký tự ở mọi `AUTH_MODE`.
- Thay đổi entity SQLite cần migration mới; đăng ký entity trong `ENTITIES` của `data-source-options.ts` (MySQL dùng chung danh sách).
- Cổng kiểm mỗi task backend: `npm run typecheck && npm run lint && npm test && npm run test:e2e`; mỗi task Flutter: `flutter analyze && flutter test`.
- Mỗi commit push ngay lên `origin/Thien-Main`.

## Review Focus

1. Email khác hoa/thường hoặc có khoảng trắng ở `/forgot` và `/reset` (`" Minh@VKU.edu.vn "`) → phải khớp tài khoản `minh@vku.edu.vn`. Test ở Task 4.
2. Hai lần bấm "Gửi mã" liên tiếp → lần hai không tạo mã mới (cooldown) nhưng vẫn 200; mã cũ vẫn dùng được. Test ở Task 4.
3. Tài khoản chỉ có Google (`password_hash = null`) đặt mật khẩu qua OTP rồi đăng nhập bằng mật khẩu được. Test ở Task 4.
4. Mã có khoảng trắng hoặc chữ (`"12 34 56"`, `"abc123"`) → 400 do DTO (`^\d{6}$`), không tính vào số lần sai. Test ở Task 4.
5. Người dùng huỷ hộp chọn tài khoản Google → không hiện lỗi, sheet vẫn mở. Test ở Task 7.

---

### Task 1: Khoá đăng nhập giả trên production

**Files:**
- Modify: `backend_api/src/auth/auth-config.ts`, `backend_api/src/auth/auth.controller.ts`, `backend_api/src/app.service.ts`, `backend_api/src/app.controller.ts`, `backend_api/test/test-app.ts`, `backend_api/.env.example`, `render.yaml`
- Test: `backend_api/src/auth/auth-config.spec.ts`, `backend_api/test/auth.e2e-spec.ts`

**Interfaces:**
- Produces: `AuthConfig.googleLogin: GoogleLogin` với `export type GoogleLogin = 'enabled' | 'mock' | 'disabled'`; `HealthStatus.google_login: GoogleLogin`.

- [ ] **Step 1: Viết test hỏng** — trong `auth-config.spec.ts` thay hai ca `ALLOW_MOCK_AUTH` bằng:

```ts
const SECRET = 'x'.repeat(32);
it('production + mock khởi động nhưng tắt đăng nhập Google', () => {
  const { config } = resolve({ NODE_ENV: 'production', JWT_SECRET: SECRET });
  expect(config.mode).toBe('mock');
  expect(config.googleLogin).toBe('disabled');
});
it.each([
  ['thiếu', {}],
  ['ngắn', { JWT_SECRET: 'short' }],
])('production với JWT_SECRET %s → không khởi động', (_, extra) => {
  expect(() => resolve({ NODE_ENV: 'production', ...extra })).toThrow(/JWT_SECRET/);
});
it('ngoài production, mock → googleLogin mock', () => {
  expect(resolve({}).config.googleLogin).toBe('mock');
});
it('google → enabled', () => {
  expect(resolve({ AUTH_MODE: 'google', GOOGLE_CLIENT_ID: 'id', JWT_SECRET: SECRET }).config.googleLogin).toBe('enabled');
});
```

Trong `test/auth.e2e-spec.ts` thay hai test `refuses to start…`/`starts in production…` bằng:

```ts
it('production + mock: /auth/google trả 404 và không tạo user', async () => {
  const testApp = await createTestApp({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) });
  try {
    const server = testApp.app.getHttpServer();
    await request(server).post('/api/v1/auth/google').send({ id_token: 'mock:victim@vku.edu.vn' }).expect(404);
    await request(server).post('/api/v1/auth/login').send({ email: 'victim@vku.edu.vn', password: 'whatever1' }).expect(401);
    const health = await request(server).get('/health').expect(200);
    expect(health.body.google_login).toBe('disabled');
  } finally {
    await testApp.close();
  }
});
it('production thiếu JWT_SECRET → không khởi động', async () => {
  await expect(createTestApp({ NODE_ENV: 'production' })).rejects.toThrow(/JWT_SECRET/);
});
```

- [ ] **Step 2: Chạy** `npx vitest run src/auth/auth-config.spec.ts` và `npx vitest run --config vitest.config.e2e.ts test/auth.e2e-spec.ts` → FAIL (`googleLogin` undefined, 200 thay vì 404).

- [ ] **Step 3: Cài đặt.** `auth-config.ts`:

```ts
export type GoogleLogin = 'enabled' | 'mock' | 'disabled';
export interface AuthConfig { mode: AuthMode; jwtSecret: string; jwtExpiresInSeconds: number; googleClientIds: string[]; googleLogin: GoogleLogin; }
```

Trong `resolveAuthConfig()`: `const production = read('NODE_ENV') === 'production';` Sau khi đọc `jwtSecret`: nếu `production && (!jwtSecret || jwtSecret.length < MIN_JWT_SECRET_LENGTH)` → `throw new Error(\`NODE_ENV=production cần JWT_SECRET dài ít nhất ${MIN_JWT_SECRET_LENGTH} ký tự.\`)`. Xoá khối `ALLOW_MOCK_AUTH`. Nhánh mock: nếu `production` → warning `'AUTH_MODE=mock trên production: đăng nhập Google tắt, chỉ dùng email + mật khẩu.'`, `googleLogin = 'disabled'`; ngược lại warning cũ và `googleLogin = 'mock'`. Nhánh google: `googleLogin = 'enabled'`.

`auth.controller.ts`: inject `@Inject(AUTH_CONFIG) private readonly config: AuthConfig`; đầu `login()` (route `auth/google`): `if (this.config.googleLogin === 'disabled') throw new NotFoundException('Đăng nhập Google chưa được bật trên máy chủ này.');`

`app.service.ts`: thêm `google_login: this.auth.googleLogin` vào `HealthStatus`/`getHealth()`; mô tả Swagger trong `app.controller.ts` thêm `google_login`.

`test/test-app.ts`: bỏ `ALLOW_MOCK_AUTH: ''`, thêm `NODE_ENV: 'test'` vào `pinned`. `.env.example`: xoá dòng `ALLOW_MOCK_AUTH`, ghi chú "production + mock: đăng nhập Google tắt". `render.yaml`: xoá cặp `ALLOW_MOCK_AUTH`.

- [ ] **Step 4: Chạy lại hai lệnh ở Step 2** → PASS; rồi cổng kiểm backend đầy đủ (CORS e2e vẫn hỏng tới Task 2 — chấp nhận ở bước này, ghi rõ khi commit).

- [ ] **Step 5: Commit** `Va loi dang nhap gia tren production: tat auth/google khi AUTH_MODE=mock, bat buoc JWT_SECRET` + push.

### Task 2: CORS production chỉ theo `CORS_ORIGINS`

**Files:**
- Modify: `backend_api/src/cors-options.ts`
- Test: `backend_api/src/cors-options.spec.ts`, `backend_api/test/cors.e2e-spec.ts`

- [ ] **Step 1: Sửa test.** Trong `cors-options.spec.ts` thay ca `allows Vercel apps in demo production mode…` bằng:

```ts
it('production không khai báo origin → tắt CORS, kể cả domain Vercel', () => {
  expect(resolve({ NODE_ENV: 'production' })).toBeNull();
});
it('origin localhost trong danh sách khớp mọi cổng localhost', () => {
  const options = resolve({ CORS_ORIGINS: 'https://smartfit.example,http://localhost:3000' });
  expect(allows(options?.origin, 'http://localhost:5173')).toBe(true);
  expect(allows(options?.origin, 'https://evil.vercel.app')).toBe(false);
});
```

`test/cors.e2e-spec.ts` dòng 55: `createTestApp({ NODE_ENV: 'production', JWT_SECRET: 'x'.repeat(32) })` (bỏ `ALLOW_MOCK_AUTH`); kiểm thêm `https://evil.vercel.app` → header undefined.

- [ ] **Step 2: Chạy** `npx vitest run src/cors-options.spec.ts` → FAIL ở ca localhost cổng khác.

- [ ] **Step 3: Cài đặt** `cors-options.ts`: xoá `VERCEL_ORIGIN` và nhánh `ALLOW_MOCK_AUTH`; `origin` thành:

```ts
origin: listed.length === 0
  ? DEV_ORIGINS
  : [...listed, ...DEV_ORIGINS.filter((rx) => listed.some((item) => rx.test(item)))],
```

(mục localhost/127.0.0.1 trong danh sách mở cho mọi cổng của chính host đó, như trước `416f061`).

- [ ] **Step 4: Cổng kiểm backend đầy đủ** → toàn bộ PASS (đây là lúc Backend CI phải xanh).

- [ ] **Step 5: Commit** `CORS production chi cho dung CORS_ORIGINS, bo mo rong *.vercel.app` + push; theo dõi `gh run list --branch Thien-Main` tới khi Backend CI xanh.

### Task 3: `MailSender` (log / brevo) và cấu hình mail

**Files:**
- Create: `backend_api/src/auth/password-reset/mail-sender.ts`, `backend_api/src/auth/password-reset/mail-config.ts`
- Test: `backend_api/src/auth/password-reset/mail-sender.spec.ts`, `backend_api/src/auth/password-reset/mail-config.spec.ts`

**Interfaces:**
- Produces:
  - `export abstract class MailSender { abstract sendResetCode(to: string, code: string): Promise<void>; }`
  - `export class LogMailSender extends MailSender` (in `[DEV] Mã đặt lại mật khẩu cho ${to}: ${code}` qua `Logger.warn`)
  - `export class BrevoMailSender extends MailSender { constructor(apiKey: string, from: string, fetchFn: typeof fetch = fetch) }`
  - `export interface MailConfig { mode: 'log' | 'brevo' | 'disabled'; brevoApiKey?: string; from?: string }`
  - `export function resolveMailConfig(env: (k: string) => string | undefined): MailConfig`
  - `export const MAIL_CONFIG = Symbol('MAIL_CONFIG')`

- [ ] **Step 1: Test hỏng** — `mail-config.spec.ts`:

```ts
const resolve = (env: Record<string, string>) => resolveMailConfig((k) => env[k]);
it('mặc định ngoài production là log', () => expect(resolve({}).mode).toBe('log'));
it('production không cấu hình → disabled', () => expect(resolve({ NODE_ENV: 'production' }).mode).toBe('disabled'));
it('production + MAIL_MODE=log → disabled (không in mã ra log production)', () =>
  expect(resolve({ NODE_ENV: 'production', MAIL_MODE: 'log' }).mode).toBe('disabled'));
it('brevo thiếu khoá → không khởi động', () => expect(() => resolve({ MAIL_MODE: 'brevo' })).toThrow(/BREVO_API_KEY/));
it('brevo đủ cấu hình', () =>
  expect(resolve({ MAIL_MODE: 'brevo', BREVO_API_KEY: 'k', MAIL_FROM: 'a@b.vn' })).toEqual({ mode: 'brevo', brevoApiKey: 'k', from: 'a@b.vn' }));
it('MAIL_MODE lạ → không khởi động', () => expect(() => resolve({ MAIL_MODE: 'smtp' })).toThrow(/MAIL_MODE/));
```

`mail-sender.spec.ts`:

```ts
it('Brevo gửi đúng endpoint, header và nội dung có mã', async () => {
  const fetchFn = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
  await new BrevoMailSender('key', 'no-reply@smartfit.vn', fetchFn).sendResetCode('minh@vku.edu.vn', '123456');
  const [url, init] = fetchFn.mock.calls[0];
  expect(url).toBe('https://api.brevo.com/v3/smtp/email');
  expect(init.headers['api-key']).toBe('key');
  const body = JSON.parse(init.body);
  expect(body.to).toEqual([{ email: 'minh@vku.edu.vn' }]);
  expect(body.sender.email).toBe('no-reply@smartfit.vn');
  expect(body.htmlContent).toContain('123456');
  expect(body.subject).toContain('SmartFit');
});
it('Brevo trả lỗi → ném Error không chứa email/mã', async () => {
  const fetchFn = vi.fn().mockResolvedValue(new Response('bad', { status: 401 }));
  const error = await new BrevoMailSender('key', 'a@b.vn', fetchFn).sendResetCode('minh@vku.edu.vn', '123456').catch((e: Error) => e);
  expect(error).toBeInstanceOf(Error);
  expect(String(error)).not.toMatch(/minh|123456/);
});
```

- [ ] **Step 2: Chạy** `npx vitest run src/auth/password-reset` → FAIL (module chưa có).

- [ ] **Step 3: Cài đặt.** `resolveMailConfig`: `mode = env('MAIL_MODE')?.trim() || 'log'`; không thuộc `log|brevo` → throw `MAIL_MODE phải là "log" hoặc "brevo"`; `brevo` thiếu `BREVO_API_KEY` hoặc `MAIL_FROM` → throw nêu tên biến; `log` + production → `{ mode: 'disabled' }`. `BrevoMailSender.sendResetCode`: `fetchFn('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key', 'content-type': 'application/json', accept: 'application/json' }, body, signal: AbortSignal.timeout(10_000) })`; `!res.ok` → `throw new Error(\`Brevo trả HTTP ${res.status}\`)`. Nội dung: subject `'SmartFit AI — Mã đặt lại mật khẩu'`, HTML gồm mã in đậm, "Mã có hiệu lực trong 10 phút.", "Nếu bạn không yêu cầu, hãy bỏ qua email này.".

- [ ] **Step 4: Chạy lại** → PASS; cổng kiểm backend.

- [ ] **Step 5: Commit** `Them MailSender (log/Brevo) cho chuc nang quen mat khau` + push.

### Task 4: Đặt lại mật khẩu bằng OTP — backend

**Files:**
- Create: `backend_api/src/database/entities/password-reset-code.entity.ts`, `backend_api/src/database/migrations/1796000000000-password-reset-codes.ts`, `backend_api/src/auth/password-reset/password-reset.service.ts`, `backend_api/src/auth/dto/forgot-password.dto.ts`, `backend_api/src/auth/dto/reset-password.dto.ts`
- Modify: `backend_api/src/database/data-source-options.ts` (ENTITIES + migrations), `backend_api/src/auth/auth.module.ts`, `backend_api/src/auth/auth.controller.ts`, `backend_api/src/auth/auth.service.ts` (export `issueToken(user)` công khai dùng lại `buildAuthResponse`), `backend_api/src/app.service.ts` (`password_reset: 'enabled' | 'disabled'`), `backend_api/test/test-app.ts` (pin `MAIL_MODE: 'log'`, `BREVO_API_KEY: ''`, `MAIL_FROM: ''`)
- Test: `backend_api/src/auth/password-reset/password-reset.service.spec.ts`, `backend_api/test/password-reset.e2e-spec.ts`

**Interfaces:**
- Consumes: `MailSender`, `MailConfig`, `MAIL_CONFIG` (Task 3); `AUTH_CONFIG.jwtSecret` (Task 1).
- Produces:
  - Entity `PasswordResetCode { id: string; user_id: string; user: Relation<User>; code_hash: string; expires_at: Date; attempts: number; consumed_at: Date | null; created_at: Date }` (bảng `password_reset_codes`, FK `ON DELETE CASCADE`).
  - `PasswordResetService.requestCode(email: string): Promise<void>`; `PasswordResetService.resetPassword(email: string, code: string, newPassword: string): Promise<User>`; `PasswordResetService.enabled: boolean`.
  - Constructor nhận thêm `now: () => Date` (token `CLOCK`, mặc định `() => new Date()`) và `randomCode: () => string` (token `OTP_GENERATOR`, mặc định `() => String(randomInt(0, 1_000_000)).padStart(6, '0')`) để test tất định.
  - `AuthService.issueToken(user: User): Promise<AuthResponseDto>`.
  - Routes: `POST /api/v1/auth/password/forgot` body `{ email }` → `{ message, resend_after_seconds: 60 }`; `POST /api/v1/auth/password/reset` body `{ email, code, new_password }` → `AuthResponseDto`.

- [ ] **Step 1: Test unit hỏng** — `password-reset.service.spec.ts` dùng `createMemoryDataSource()` (chạy migration thật) và `FakeMailSender` ghi lại `{ to, code }[]`; đồng hồ giả `let t = new Date('2026-12-09T00:00:00Z')`. Các ca (mỗi ca một `it`):
  1. email chưa đăng ký → không gửi mail, không ném lỗi.
  2. email `' Minh@VKU.edu.vn '` khớp user `minh@vku.edu.vn` → gửi 1 mail tới `minh@vku.edu.vn`.
  3. gửi lại trong 60 s → không gửi thêm; sau 61 s → gửi mã mới, mã cũ không còn dùng được.
  4. mã thứ 6 trong 1 giờ (mỗi lần cách 61 s) → không gửi.
  5. reset đúng mã → `password_hash` đổi, `verifyPassword(new, hash)` true, mã bị `consumed_at`, dùng lại mã đó → `BadRequestException`.
  6. hết hạn (t + 10 phút 1 giây) → `BadRequestException`.
  7. sai 5 lần → lần 6 với mã đúng vẫn `BadRequestException`.
  8. user chỉ có Google (`password_hash: null`) → reset thành công, đăng nhập mật khẩu được.
  9. `MailSender` ném lỗi → `requestCode` ném `ServiceUnavailableException`, mã vừa tạo bị xoá (reset bằng mã đó → 400).
  10. `MAIL_CONFIG.mode === 'disabled'` → `requestCode` ném `ServiceUnavailableException` ngay, kể cả email chưa đăng ký.

- [ ] **Step 2: Test e2e hỏng** — `test/password-reset.e2e-spec.ts` với `createTestApp({}, (b) => b.overrideProvider(MailSender).useValue(fakeMail))`: đăng ký `minh@vku.edu.vn` → `/forgot` 200 có `resend_after_seconds: 60` → lấy mã từ `fakeMail.sent` → `/reset` 200 trả `access_token` → đăng nhập mật khẩu mới 200, mật khẩu cũ 401. Thêm: `/forgot` cho email không tồn tại → 200 cùng `message`; `/reset` với `code: '12 34 56'` → 400 và lần thử đúng sau đó vẫn thành công (DTO chặn trước, không tăng `attempts`); `/health` có `password_reset: 'enabled'`.

- [ ] **Step 3: Chạy** cả hai → FAIL.

- [ ] **Step 4: Cài đặt.**
  - Migration `PasswordResetCodes1796000000000`: `createTable('password_reset_codes', [id varchar(36) PK, user_id varchar(36) not null, code_hash varchar(64) not null, expires_at datetime not null, attempts integer default 0, consumed_at datetime null, created_at datetime not null])`, index `(user_id, created_at)`, FK `user_id → users.id ON DELETE CASCADE`; `down` → `dropTable`. Theo đúng kiểu `1793498400000-feedback-receipts.ts`.
  - DTO: `ForgotPasswordDto { @IsEmail({}, { message: 'Email không hợp lệ.' }) @MaxLength(320) email }`; `ResetPasswordDto { email (như trên); @Matches(/^\d{6}$/, { message: 'Mã xác nhận gồm 6 chữ số.' }) code; new_password (ràng buộc giống `RegisterDto.password`) }`.
  - Service: `hash(userId, code) = createHmac('sha256', jwtSecret).update(\`${userId}:${code}\`).digest('hex')`. `requestCode`: kiểm `enabled` → tìm user theo email chuẩn hoá; không có → chạy `hash('00000000-0000-0000-0000-000000000000', '000000')` rồi return; lấy mã mới nhất của user: nếu `now - created_at < 60 s` → return; đếm mã trong 1 giờ ≥ 5 → return; `update` các mã chưa dùng của user `consumed_at = now`; lưu mã mới (`created_at = now`, `expires_at = now + 10 phút`); `await mail.sendResetCode(email, code)` trong try — lỗi → `delete` mã vừa lưu, log `'Gửi email đặt lại mật khẩu thất bại'` (không email/mã), ném `ServiceUnavailableException(DISABLED_MESSAGE)`. `resetPassword`: user theo email; lấy mã mới nhất `consumed_at IS NULL`; không có / hết hạn / `attempts >= 5` → 400; so `timingSafeEqual(Buffer.from(hash(...), 'hex'), Buffer.from(row.code_hash, 'hex'))`; sai → `attempts += 1` rồi 400; đúng → trong transaction: `users.update(password_hash = hashPassword(new))`, `consumed_at = now`; trả user.
  - Controller: hai route `@HttpCode(200)`; `/forgot` trả `{ message: 'Nếu email đã đăng ký, mã xác nhận đã được gửi.', resend_after_seconds: 60 }`; `/reset` → `this.auth.issueToken(await this.passwordReset.resetPassword(...))`.
  - `AuthModule`: `TypeOrmModule.forFeature([User, PasswordResetCode])`; providers `MAIL_CONFIG` (factory `resolveMailConfig`), `MailSender` (factory: `brevo` → `BrevoMailSender`, còn lại → `LogMailSender`), `CLOCK`, `OTP_GENERATOR`, `PasswordResetService`.

- [ ] **Step 5: Chạy** unit + e2e → PASS; cổng kiểm backend; `npm run build && npm run test:smoke`.

- [ ] **Step 6: Commit** `Quen mat khau: ma OTP 6 so qua email (forgot/reset), gioi han gui lai va so lan thu` + push.

### Task 5: Quên mật khẩu — Flutter

**Files:**
- Create: `frontend_app/lib/widgets/forgot_password_sheet.dart`, `frontend_app/test/fixtures/password_forgot.json`
- Modify: `frontend_app/lib/services/api_client.dart`, `frontend_app/lib/providers/auth_provider.dart`, `frontend_app/lib/models/api/account.dart` (`HealthStatus.googleLogin`, `passwordReset` — `String?`, đọc `google_login`/`password_reset` khi có), `frontend_app/lib/widgets/auth_sheet.dart`, `frontend_app/test/fake_backend.dart`, `frontend_app/test/fixtures/health.json`
- Test: `frontend_app/test/screens/forgot_password_test.dart`, `frontend_app/test/providers/auth_provider_test.dart`

**Interfaces:**
- Produces: `ApiClient.forgotPassword(String email) → Future<int>` (trả `resend_after_seconds`); `ApiClient.resetPassword({required String email, required String code, required String newPassword}) → Future<AuthResult>`; `AuthProvider.requestPasswordReset(String email) → Future<int?>` (null khi lỗi, `error` được đặt); `AuthProvider.resetPassword({email, code, newPassword}) → Future<bool>`; `Future<bool> showForgotPasswordSheet(BuildContext context, {String initialEmail = ''})`; `AuthProvider.loadServerFeatures() → Future<void>` (gọi `/health` một lần, lưu `HealthStatus? _server`, lỗi mạng → giữ null); `bool get passwordResetAvailable` (false chỉ khi server báo `password_reset == 'disabled'`).

- [ ] **Step 1: Test hỏng** — `forgot_password_test.dart` (dựng như `auth_login_test.dart`): mở sheet đăng nhập → bấm `Key('auth-forgot-link')` → nhập email vào `Key('forgot-email-input')` → bấm `Key('forgot-send-button')` → thấy `Key('forgot-code-input')`; nhập `123456`, mật khẩu mới vào `Key('forgot-password-input')` và `Key('forgot-confirm-input')` → bấm `Key('forgot-reset-button')` → `auth.isSignedIn == true`, request cuối là `/api/v1/auth/password/reset` với body `{email, code, new_password}`. Ca phụ: `/health` báo `password_reset: 'disabled'` → không có `auth-forgot-link`; mật khẩu xác nhận khác → hiện `'Mật khẩu xác nhận không khớp.'`, không gửi request; backend trả 400 → hiện message từ fixture `error_400`; nút `Key('forgot-resend-button')` bị tắt và hiện "Gửi lại mã (60s)" ngay sau khi gửi.

- [ ] **Step 2: Chạy** `flutter test test/screens/forgot_password_test.dart` → FAIL.

- [ ] **Step 3: Cài đặt.** FakeBackend: `'/api/v1/auth/password/forgot': 'password_forgot'`, `'/api/v1/auth/password/reset': 'auth_login'`; fixture `password_forgot.json` = `{"message":"Nếu email đã đăng ký, mã xác nhận đã được gửi.","resend_after_seconds":60}`; `health.json` thêm `"google_login": "mock", "password_reset": "enabled"`. `ForgotPasswordSheet` (StatefulWidget, cùng khung với `PasswordAuthSheet`: nền trắng bo góc, `NoticePanel` cho lỗi, `GradientButton`): bước 1 email → `requestPasswordReset` → bước 2; đếm ngược bằng `Timer.periodic` 1 s, huỷ trong `dispose`; bước 2 kiểm 6 chữ số và khớp xác nhận tại chỗ rồi `resetPassword` → `Navigator.pop(context, true)`. `main.dart` gọi `unawaited(_auth!.loadServerFeatures())` sau khi tạo `AuthProvider`. Trong `PasswordAuthSheet` chế độ đăng nhập, dưới ô mật khẩu (chỉ khi `auth.passwordResetAvailable`): `Align(alignment: Alignment.centerRight, child: TextButton(key: Key('auth-forgot-link'), child: Text('Quên mật khẩu?')))` → `final ok = await showForgotPasswordSheet(context, initialEmail: _email.text); if (ok && mounted) Navigator.pop(context, true);`.

- [ ] **Step 4: Chạy** test mới + `flutter analyze && flutter test` → PASS.

- [ ] **Step 5: Commit** `App: man hinh quen mat khau 2 buoc (gui ma OTP, dat mat khau moi)` + push.

### Task 6: Gỡ code chết của luồng mock trong app

**Files:**
- Delete: `frontend_app/lib/services/smartfit_service.dart`
- Modify: `frontend_app/lib/providers/auth_provider.dart` (`signIn` → `signInWithIdToken`), các test gọi `signIn(` (`test/providers/auth_provider_test.dart`, `test/screens/profile_automated_flow_test.dart`)

- [ ] **Step 1:** `grep -rn "smartfit_service\|SmartFitService" lib test` → chỉ còn chính file đó; xoá. Đổi tên method và chỗ gọi.
- [ ] **Step 2:** `flutter analyze && flutter test` → PASS.
- [ ] **Step 3: Commit** `Go SmartFitService khong dung, doi ten signIn thanh signInWithIdToken` + push.

### Task 7: Google Sign-In — Flutter

**Files:**
- Create: `frontend_app/lib/services/google_auth.dart`, `frontend_app/lib/services/google_button_stub.dart`, `frontend_app/lib/services/google_button_web.dart` (chép từ `git show Thien-Source:<path>`), `frontend_app/lib/widgets/google_sign_in_section.dart`, `frontend_app/test/fake_google_auth.dart` (chép từ `Thien-Source`)
- Modify: `frontend_app/pubspec.yaml` (`google_sign_in: ^7.2.0`, `google_sign_in_web: ^1.1.3`; dev: `google_sign_in_platform_interface: ^3.1.0`), `frontend_app/lib/providers/auth_provider.dart`, `frontend_app/lib/main.dart`, `frontend_app/lib/widgets/auth_sheet.dart`, `frontend_app/test/app_harness.dart`, `frontend_app/vercel-build.sh`
- Test: `frontend_app/test/screens/google_sign_in_test.dart`, `frontend_app/test/providers/auth_provider_test.dart`

**Interfaces:**
- Consumes: `HealthStatus.googleLogin`, `AuthProvider.loadServerFeatures()` (Task 5), `AuthProvider.signInWithIdToken` (Task 6).
- Produces: `AuthProvider({required ApiClient api, required SharedPreferences prefs, GoogleAuth? google})`; `GoogleAuthSupport get googleSupport` (`unsupported` khi `google == null`); `bool get googleLoginAvailable` (support ≠ unsupported/notConfigured **và** server báo `google_login == 'enabled'`); `Future<bool> signInWithGoogle()` (huỷ → false, không đặt `error`); web: provider lắng nghe `google.webTokens` → `signInWithIdToken`; `signOut()` gọi thêm `google?.signOut()`. Widget `GoogleSignInSection` (`Key('google-signin-button')` trên Android, `google.button()` trên web, đường kẻ "hoặc"); ẩn hoàn toàn khi `!googleLoginAvailable`.

- [ ] **Step 1: Test hỏng** — `google_sign_in_test.dart` với `FakeGoogleAuth` và `backend.responses['/health'] = {..., 'google_login': 'enabled'}`:
  1. bấm `google-signin-button` trong sheet đăng nhập → request `/api/v1/auth/google` body `{'id_token': 'google-id-token'}`, `auth.isSignedIn`, sheet đóng.
  2. `fakeGoogle.token = null` (huỷ) → không request, `auth.error == null`, sheet vẫn mở.
  3. `fakeGoogle.error = GoogleAuthException('X')` → hiện `'X'`.
  4. `/health` báo `'mock'` hoặc `support = notConfigured` → không có `google-signin-button`.
  5. `support = button`: `fakeGoogle.sendWebToken('w')` → request với `id_token: 'w'`.
  Chuyển test `PluginGoogleAuth` của nhánh cũ nếu có (`git show Thien-Source:frontend_app/test/services/google_auth_test.dart`).

- [ ] **Step 2: Chạy** → FAIL.

- [ ] **Step 3: Cài đặt** theo Interfaces; `main.dart` truyền `google: PluginGoogleAuth()`; `app_harness.dart` nhận `GoogleAuth? google`. `GoogleSignInSection` đặt trên nút submit ở chế độ đăng nhập lẫn đăng ký. `vercel-build.sh`: `./_flutter/bin/flutter build web --release ${GOOGLE_WEB_CLIENT_ID:+--dart-define=GOOGLE_WEB_CLIENT_ID=$GOOGLE_WEB_CLIENT_ID} ${API_BASE_URL:+--dart-define=API_BASE_URL=$API_BASE_URL}`.

- [ ] **Step 4: Chạy** `flutter pub get && flutter analyze && flutter test` → PASS; `flutter build web --release` và `flutter build apk --debug` thành công.

- [ ] **Step 5: Commit** `App: dang nhap Google that (Android, web), an nut khi may chu chua bat` + push; Frontend CI xanh.

### Task 8: Integration test với backend thật

**Files:**
- Create: `frontend_app/integration_test/backend_smoke_test.dart`

- [ ] **Step 1:** Test dùng `ApiClient(baseUrl: resolveApiBaseUrl())` gọi backend thật (mock mode, `MAIL_MODE=log`): `/health` → `register` (email ngẫu nhiên theo timestamp) → `generatePlan` (profile hợp lệ từ fixture) → `swapMeal` → `submitFeedback` ngày 1 → `history` chứa `plan_id` → `forgotPassword` trả 60 → `deleteAccount`. Ghi chú đầu file: chạy tay, không chạy trong CI.
- [ ] **Step 2:** Chạy backend `npm run start:dev` rồi `flutter test integration_test -d macos` (hoặc `-d emulator-…` nếu có) → PASS. Không có thiết bị → ghi rõ trong PLAN là UNVERIFIED.
- [ ] **Step 3: Commit** `Them integration test goi backend that tu app` + push.

### Task 9: Tài liệu, PLAN, BRD, hướng dẫn deploy

**Files:**
- Modify: `CLAUDE.md`, `README.md`, `docs/PLAN.md`, `docs/SETUP_CREDENTIALS.md`, `BRD.md`, `backend_api/.env.example`
- Create: `docs/DEPLOY_CHECKLIST.md`

- [ ] **Step 1:** `CLAUDE.md`: thay mô tả Gemini/Google-only cũ bằng hiện trạng (Groq, email + mật khẩu + Google, OTP, MySQL/TiDB `synchronize`, Render/Vercel, `/health` fields, `MAIL_MODE`, `test-app.ts` listen sẵn).
- [ ] **Step 2:** `BRD.md`: tăng phiên bản, changelog: FR-6 thêm Google Sign-In thật và quên mật khẩu OTP email; NFR: production không chạy đăng nhập giả.
- [ ] **Step 3:** `docs/PLAN.md`: thêm task mới (đã DONE kèm evidence), cập nhật trạng thái 2.6/3.9/5.9 theo CI run thật, 5.10/6.7 theo Task 8, 9.5 DONE; "Known notes" ghi 2 giới hạn đã chấp nhận.
- [ ] **Step 4:** `docs/SETUP_CREDENTIALS.md` + `docs/DEPLOY_CHECKLIST.md`: Google Cloud (OAuth client web + Android SHA-1, Authorized JavaScript origins = domain Vercel), Brevo (tạo API key, xác minh sender), biến Render (`AUTH_MODE=google`, `GOOGLE_CLIENT_ID`, `MAIL_MODE=brevo`, `BREVO_API_KEY`, `MAIL_FROM`, xoá `ALLOW_MOCK_AUTH`), biến Vercel (`GOOGLE_WEB_CLIENT_ID`, `API_BASE_URL`), cách kiểm sau deploy (`/health`, thử `mock:` → 404).
- [ ] **Step 5: Commit** `Cap nhat tai lieu, PLAN, BRD va checklist deploy cho Google login + OTP` + push.

### Task 10: Xác minh cuối, PR, báo cáo

- [ ] **Step 1:** Cổng kiểm đầy đủ backend + frontend trên máy; `gh run list --branch Thien-Main --limit 4` → Backend CI và Frontend CI `success` cho commit cuối.
- [ ] **Step 2:** Review toàn nhánh (`superpowers:requesting-code-review`), xử lý góp ý.
- [ ] **Step 3:** `gh pr create --base main --head Thien-Main` — tiêu đề và mô tả tiếng Việt: tóm tắt lỗ hổng, tính năng, việc deploy bạn cần làm (trỏ `docs/DEPLOY_CHECKLIST.md`), cảnh báo deploy lại Render sớm.
- [ ] **Step 4:** Artifact báo cáo cho người dùng (HTML): hiện trạng main, lỗ hổng và cách vá, tính năng mới, kết quả test/CI, PR link, checklist deploy, giới hạn đã chấp nhận.
