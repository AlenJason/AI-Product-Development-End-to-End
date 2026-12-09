# Spec — Vá đăng nhập giả, Google Sign-In thật, Quên mật khẩu bằng OTP, hoàn thiện phần còn lại

- **Ngày:** 09/12/2026 · **Nhánh:** `Thien-Main` (tách từ `origin/main` @ `416f061`) · **Trạng thái:** chờ duyệt
- **Liên quan:** [PLAN.md](../../PLAN.md) task 2.6, 3.9, 5.9, 5.10, 6.7, 9.4, 9.5 · BRD §FR-6 (tài khoản)

## 1. Hiểu yêu cầu

**Người dùng yêu cầu:** giữ social login, thêm "Quên mật khẩu" có OTP để đổi mật khẩu, và hoàn thiện các phần còn thiếu của app.

**Giả định (người dùng giao cho tự quyết):**

- Social login = **chỉ Google** (backend đã có `GoogleIdTokenVerifier`; code Flutter `google_sign_in` 7.x có sẵn ở nhánh `Thien-Source` để chuyển sang). Facebook/Apple ngoài phạm vi.
- OTP gửi qua **email** (tài khoản định danh bằng email; app không có số điện thoại).
- Nền tảng: **Android và web** (hai bản đang deploy). Windows/macOS: nút Google ẩn.
- Tài khoản mật khẩu và tài khoản Google **cùng email là một tài khoản** (đã là hành vi hiện tại của `findOrCreateUser`). Người chỉ có Google dùng "Quên mật khẩu" để đặt mật khẩu lần đầu.
- Dịch vụ miễn phí: backend ở Render free.

**Thành công khi:**

1. Không ai đăng nhập được thành người khác chỉ bằng việc biết email (lỗ `mock:<email>` đóng trên production).
2. "Đăng nhập với Google" chạy trên Android và web với `AUTH_MODE=google`.
3. Người quên mật khẩu nhận mã 6 số qua email, nhập mã + mật khẩu mới → được đăng nhập.
4. Backend CI và Frontend CI xanh trên commit cuối của nhánh.

## 2. Phần A — Vá lỗ đăng nhập giả trên production (làm và đẩy trước)

**Hiện trạng:** `render.yaml` không đặt `AUTH_MODE` → mặc định `mock`; `ALLOW_MOCK_AUTH=true` cho phép khởi động; `POST /api/v1/auth/google` nhận `mock:<email>` và trả JWT của user có email đó, kể cả tài khoản mật khẩu.

**Thay đổi:**

- `resolveAuthConfig()`:
  - Bỏ hẳn `ALLOW_MOCK_AUTH`. `NODE_ENV=production` + `AUTH_MODE=mock` **vẫn khởi động**, nhưng cấu hình ghi `googleLogin: 'disabled'` → không bao giờ dùng `MockIdTokenVerifier` trên production.
  - Production (mọi mode) bắt buộc `JWT_SECRET` ≥ 32 ký tự, nếu không → không khởi động (Render đang `generateValue: true` nên đã đạt).
  - Ngoài production: `mock` như cũ (dev/test dùng `mock:<email>`).
- `POST /api/v1/auth/google` khi Google login bị tắt → **404** `{ message: 'Đăng nhập Google chưa được bật trên máy chủ này.' }`.
- `GET /health` thêm `google_login: "enabled" | "mock" | "disabled"` để app biết có hiện nút hay không.
- `render.yaml`: xoá `ALLOW_MOCK_AUTH`.
- **CORS:** bỏ nhánh "`ALLOW_MOCK_AUTH` → cho mọi `*.vercel.app` + localhost" trong `cors-options.ts`; production chỉ cho đúng `CORS_ORIGINS`. Giữ test e2e cũ; sửa unit test tương ứng. Khôi phục hành vi đã có trước `416f061`: origin `http://localhost:<port>` trong danh sách khớp mọi cổng localhost.

**Test:** unit `auth-config.spec.ts` (production+mock → googleLogin disabled; production thiếu/ngắn `JWT_SECRET` → throw); e2e: production+mock gửi `mock:a@b.c` → 404, không tạo user; dev+mock → 200 như cũ.

## 3. Phần B — Google Sign-In thật

**Backend** (đã gần đủ):

- `GoogleIdTokenVerifier`: bắt buộc `email_verified === true` (nếu không → 401). Không ghi log nội dung lỗi của thư viện (chứa token/email).
- Liên kết theo email giữ nguyên: Google đã xác minh email nên gộp với tài khoản mật khẩu cùng email là an toàn.
- `GOOGLE_CLIENT_ID` nhận nhiều client (web + Android), như hiện tại.

**Flutter:**

- Thêm `google_sign_in` 7.x + `google_sign_in_web`; chuyển từ `Thien-Source`: `lib/services/google_auth.dart` (`GoogleAuth` trừu tượng, `PluginGoogleAuth`, `support`: `unsupported`/`notConfigured`/`button`/`interactive`), `google_button_stub.dart` / `google_button_web.dart` (nút `renderButton()` trên web), sửa cho khớp `AuthProvider` của main.
- `AuthProvider.signInWithGoogle()` → `GoogleAuth` lấy ID token → `ApiClient.loginWithGoogle()`; huỷ → không báo lỗi; lỗi SDK → câu tiếng Việt (không hiện mô tả của SDK).
- `PasswordAuthSheet` và `WelcomeScreen`: thêm nút "Đăng nhập với Google" + đường kẻ "hoặc". Ẩn khi `support` là `unsupported`/`notConfigured` hoặc `/health` báo `google_login: "disabled"`.
- Cấu hình: `--dart-define=GOOGLE_WEB_CLIENT_ID=<web client id>` (web: `clientId`; Android: `serverClientId`). `vercel-build.sh` đọc biến môi trường `GOOGLE_WEB_CLIENT_ID` nếu có.
- Xoá code chết `lib/services/smartfit_service.dart` (không màn hình nào dùng). `AuthProvider.signIn(idToken)` giữ cho test, đổi tên rõ nghĩa `signInWithIdToken`.

**Test:** `FakeGoogleAuth` (chuyển từ `Thien-Source`): bấm nút → đăng nhập, huỷ → không lỗi, 401 → thông báo; nút ẩn khi notConfigured. Unit verifier: `email_verified: false` → 401 (ký token bằng khoá RSA tạm như test hiện có).

**Việc người dùng phải làm (ngoài code):** OAuth client web + Android (SHA-1 của keystore) trên Google Cloud Console (dùng lại project đã có ở nhánh cũ nếu còn), thêm origin Vercel vào "Authorized JavaScript origins", đặt `AUTH_MODE=google` + `GOOGLE_CLIENT_ID` trên Render. Hướng dẫn ghi vào `docs/SETUP_CREDENTIALS.md`.

## 4. Phần C — Quên mật khẩu bằng OTP qua email

### API (tiền tố `/api/v1/auth/password`)

| Endpoint | Body | Kết quả |
|---|---|---|
| `POST /forgot` | `{ email }` | Luôn **200** `{ message: 'Nếu email đã đăng ký, mã xác nhận đã được gửi.', resend_after_seconds: 60 }` — không lộ email có tồn tại hay không. |
| `POST /reset` | `{ email, code, new_password }` | Đúng → **200** `AuthResponseDto` (đăng nhập luôn). Sai/hết hạn/hết lượt → **400** `'Mã xác nhận không đúng hoặc đã hết hạn.'` (một câu chung). |

`new_password` dùng cùng ràng buộc với đăng ký (`RegisterDto`).

### Dữ liệu — bảng `password_reset_codes`

`id` (uuid), `user_id` (FK `users.id`, `ON DELETE CASCADE`), `code_hash` (HMAC-SHA256(`JWT_SECRET`, `user_id:code`) — không lưu mã gốc), `expires_at` (+10 phút), `attempts` (int, mặc định 0), `consumed_at` (nullable), `created_at`. Migration cho SQLite; MySQL đang `synchronize: true` nên tự tạo bảng từ entity.

### Quy tắc

- Mã 6 chữ số từ `crypto.randomInt`. Hết hạn sau 10 phút.
- Gửi lại: tối thiểu 60 giây giữa hai mã của cùng user; tối đa 5 mã/giờ/user. Vượt → vẫn trả 200 chung (không gửi thêm).
- Tạo mã mới → vô hiệu các mã cũ chưa dùng của user đó.
- `/reset`: chỉ xét mã mới nhất còn hạn; sai → `attempts += 1`; đạt 5 lần sai → mã bị huỷ. So khớp bằng `timingSafeEqual`.
- Thành công → cập nhật `password_hash`, đánh dấu `consumed_at`, trả JWT mới.
- Email không tồn tại: vẫn chạy một phép HMAC giả để thời gian phản hồi gần giống.
- Không ghi log email hay mã trên production.

### Gửi email — `MailSender` (DI token trừu tượng, cùng kiểu `IdTokenVerifier`)

| `MAIL_MODE` | Hành vi |
|---|---|
| `log` (mặc định ngoài production) | Ghi log `"[DEV] Mã đặt lại mật khẩu cho <email>: <code>"` — chỉ để phát triển. |
| `brevo` | Gọi Brevo Transactional Email HTTP API (`BREVO_API_KEY`, `MAIL_FROM` là email đã xác minh trên Brevo; gói free 300 email/ngày). Dùng `fetch`, timeout 10 s, không thêm dependency. |

Chọn HTTP API thay cho SMTP vì nền tảng free thường chặn cổng SMTP ra ngoài và không cần thêm thư viện. Production + `MAIL_MODE=log` (hoặc thiếu biến) → `/forgot` trả **503** `'Chức năng quên mật khẩu tạm chưa khả dụng.'` và `/health` báo `password_reset: "disabled"`. ~~Gửi mail lỗi → **503** cùng câu~~ (đã đổi sau review: gửi nền, lỗi chỉ ghi log và huỷ mã — xem mục "Sửa sau review"). Nội dung email: tiếng Việt, mã + thời hạn 10 phút + "Nếu bạn không yêu cầu, hãy bỏ qua email này".

### Flutter

- `PasswordAuthSheet` (chế độ đăng nhập): link "Quên mật khẩu?" → `ForgotPasswordSheet` 2 bước:
  1. Nhập email → gọi `/forgot` → sang bước 2.
  2. Nhập mã 6 số + mật khẩu mới + xác nhận → `/reset` → đăng nhập, đóng sheet, báo "Đã đặt lại mật khẩu".
- Nút "Gửi lại mã" đếm ngược 60 giây. Lỗi hiển thị `ApiException.message`.
- Ẩn link khi `/health` báo `password_reset: "disabled"`.
- `ApiClient.forgotPassword()`, `resetPassword()`; `AuthProvider.requestPasswordReset()`, `resetPassword()`.

**Test:** backend unit (`password-reset.service.spec.ts`: hết hạn, sai 5 lần, gửi lại quá sớm, mã cũ bị vô hiệu, email không tồn tại không gửi mail, mail lỗi → 503) + e2e (luồng đầy đủ với `FakeMailSender` bắt mã); Flutter widget test cho sheet 2 bước với `FakeBackend`.

### Sửa sau review (09/12/2026)

- Gửi email chạy nền: `/forgot` trả lời ngay như nhau với mọi email (không lộ tài khoản qua thời gian phản hồi). Gửi lỗi → ghi log, huỷ mã, **không** trả 503 nữa; 503 chỉ còn khi máy chủ chưa cấu hình mail.
- Thời gian chờ 60 giây chốt bằng `UPDATE users SET password_reset_requested_at … WHERE … <= now-60s` (atomic); lượt thử chốt bằng UPDATE có điều kiện trên dòng mã.

### Giới hạn đã biết (không làm trong spec này)

- JWT cũ không bị thu hồi khi đặt lại mật khẩu (JWT chỉ chứa `sub`, chưa có `token_version`). Ghi vào PLAN "Known notes".
- Đăng nhập bằng mật khẩu chưa có rate limit chống dò mật khẩu (main không có module rate limit). Ghi vào PLAN.

## 5. Phần D — Hoàn thiện phần còn lại của PLAN

| Task | Việc làm trong code | Cần người dùng |
|---|---|---|
| 2.6, 3.9, 5.9 CI | Đã sửa `ECONNRESET` (commit `554122f`); Phần A sửa CORS → CI xanh; ghi URL run vào PLAN | — |
| 5.10, 6.7 integration test | Thêm `frontend_app/integration_test/backend_smoke_test.dart`: chạy với backend thật ở chế độ mock (đăng ký → tạo plan → đổi món → feedback → lịch sử → quên mật khẩu qua `MAIL_MODE=log` không kiểm được mã, nên chỉ kiểm `/forgot` 200). Chạy tay trên emulator nếu máy có. | Chạy trên máy thật |
| 9.5 tài liệu | Cập nhật `CLAUDE.md` (đang tả Gemini/Google cũ → Groq, mật khẩu, MySQL/TiDB, Render/Vercel, phần mới), `README.md`, `docs/PLAN.md`, `docs/SETUP_CREDENTIALS.md`, `.env.example`; BRD tăng phiên bản + changelog cho FR-6 (Google + quên mật khẩu) | Duyệt BRD |
| 9.1–9.4 deploy/nghiệm thu | Viết checklist biến môi trường Render/Vercel | Đặt biến trên Render/Vercel/Google/Brevo, deploy lại, nghiệm thu |
| 9.6 slide/video | Ngoài phạm vi spec này — làm riêng nếu cần | Quay video |

## 6. Thứ tự triển khai và commit

1. Phần A (+ CORS) → CI xanh → đẩy nhánh, **báo nhóm deploy lại Render ngay**.
2. Phần C backend → Phần C Flutter.
3. Phần B backend → Phần B Flutter.
4. Phần D: integration test, tài liệu, PLAN.

Mỗi bước TDD; trước mỗi commit chạy `npm run typecheck && npm run lint && npm test && npm run test:e2e` (backend) hoặc `flutter analyze && flutter test` (frontend). Commit tiếng Việt, đẩy lên `origin/Thien-Main`, cuối cùng mở PR vào `main` để nhóm review.
