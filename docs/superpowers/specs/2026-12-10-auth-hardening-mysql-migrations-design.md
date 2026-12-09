# Spec — Giới hạn đăng nhập sai, thu hồi phiên khi đổi mật khẩu, migration MySQL, tách code Gemini

- **Ngày:** 10/12/2026 · **Nhánh:** `Thien-Main` (PR #11) · **Trạng thái:** chờ duyệt
- **Nguồn yêu cầu:** người dùng chọn cả 4 cải thiện; Gemini → "tách phần dùng chung, giữ Gemini tuỳ chọn"; TiDB → "giữ dữ liệu".

## 1. Hiểu yêu cầu

**Người dùng chọn:** (1) giới hạn đăng nhập sai, (2) đăng xuất phiên cũ khi đổi/đặt lại mật khẩu, (3) migration cho MySQL thay `synchronize`, (4) dọn code Gemini ở mức tách phần dùng chung.

**Giả định:** backend Render chạy 1 instance (gói free) nhưng thiết kế không dựa vào điều đó (bộ đếm nằm trong DB); dữ liệu TiDB hiện có là thật, phải giữ; không thêm dependency mới.

**Thành công khi:**
1. Thử sai mật khẩu liên tục bị chặn bằng 429 kèm câu tiếng Việt và `Retry-After`; người dùng thật không bị khoá vĩnh viễn.
2. Sau khi đổi hoặc đặt lại mật khẩu, mọi JWT cũ nhận 401; thiết bị vừa đổi mật khẩu vẫn đăng nhập.
3. Production MySQL không còn `synchronize`; deploy lên TiDB đang có dữ liệu không mất dòng nào; DB trống tạo đủ bảng.
4. `groq-plan.service.ts` và các service điều chỉnh không còn import từ `gemini.service.ts`; Gemini vẫn chọn được bằng `PLAN_AI_PROVIDER=gemini`.
5. Toàn bộ test hiện có vẫn xanh; CI có thêm job chạy migration + e2e trên MySQL.

## 2. Phần A — Giới hạn đăng nhập sai (và gửi mã quên mật khẩu)

- Bảng mới `auth_rate_limits`: `key` (varchar 64, PK, SHA-256 của khoá logic — không lưu email/IP gốc), `window_start` (datetime), `count` (int). Cửa sổ cố định.
- `RateLimitService.hit(key, limit, windowMs): Promise<{ allowed: boolean; retryAfterSeconds: number }>` — tăng đếm atomic bằng một câu upsert theo dialect (SQLite `INSERT … ON CONFLICT … DO UPDATE`, MySQL `INSERT … ON DUPLICATE KEY UPDATE`), cửa sổ hết hạn thì đặt lại về 1. `peek()` đọc không tăng; `reset(key)` xoá.
- Áp dụng:

| Endpoint | Khoá | Giới hạn | Đếm khi |
|---|---|---|---|
| `POST /auth/login` | `login:email+ip` | 5 / 15 phút | chỉ khi sai; đăng nhập đúng → xoá khoá |
| `POST /auth/login` | `login-ip:ip` | 30 / 15 phút | chỉ khi sai |
| `POST /auth/password/forgot` | `forgot-ip:ip` | 10 / giờ | mọi request (chặn spam gửi mail tới nhiều email) |
| `POST /auth/password/reset` | `reset-ip:ip` | 20 / giờ | chỉ khi sai |

- Kiểm trước khi xử lý: khoá đã vượt → 429 `{ statusCode: 429, message: 'Bạn thử quá nhiều lần. Vui lòng thử lại sau <n> phút.' }` + header `Retry-After`. Khoá theo email+IP (không chỉ email) để kẻ xấu không khoá được tài khoản người khác.
- IP: `req.ip`; `TRUST_PROXY_HOPS` (mặc định 0; Render = 1) đặt Express `trust proxy` trong `configureApp()`. IPv6 gộp theo /64, `::ffff:a.b.c.d` → IPv4.
- `RATE_LIMIT_AUTH=off` tắt (test), giá trị khác `off`/rỗng → không khởi động. `createTestApp()` ghim `off`; test riêng bật lại.
- App: `ApiClient` đã có `ApiException`; 429 hiện đúng câu của server trong bảng đăng nhập / quên mật khẩu (thêm `TooManyRequestsException` nếu ApiClient chưa phân biệt).

## 3. Phần B — Thu hồi phiên khi đổi / đặt lại mật khẩu

- Cột `users.token_version` (int, mặc định 0). JWT payload `{ sub, ver }`.
- `authenticate()`: `payload.ver ?? 0` khác `user.token_version` → 401 `'Phiên đăng nhập đã hết hiệu lực vì mật khẩu vừa thay đổi, vui lòng đăng nhập lại.'` Token cũ không có `ver` được coi là 0 (không đăng xuất hàng loạt khi deploy).
- `changePassword()` và `resetPassword()` tăng `token_version` trong cùng câu UPDATE đổi `password_hash`.
- **Thay đổi hợp đồng:** `POST /auth/change-password` trả `{ message, access_token, user }` (thêm token mới) để thiết bị đang đổi không bị đăng xuất. App lưu token mới. `/reset` vốn đã trả token.
- Đăng nhập Google không đổi `token_version`.

## 4. Phần C — Migration cho MySQL (giữ dữ liệu)

- Bộ migration riêng `src/database/migrations/mysql/`; `resolveDataSourceOptions()` MySQL: `synchronize: false`, `migrationsRun: true` (bật/tắt bằng `DATABASE_RUN_MIGRATIONS`, mặc định bật).
- **`MysqlBaseline…`**: schema đúng như production đang có (entities tại `main@416f061`: `users` có profile columns, `plan_records`, `plan_meal_items`, `plan_workout_items`, `feedback_receipts`). `up()`: nếu bảng `users` đã tồn tại → không làm gì (DB do `synchronize` tạo trước đây; TypeORM vẫn ghi migration là đã chạy); nếu chưa → tạo đủ bảng. SQL lấy từ TypeORM schema diff trên MySQL trống, không viết tay.
- Migration tiếp theo chạy bình thường trên mọi DB: `password_reset_codes`, `users.password_reset_requested_at`, `users.token_version`, `auth_rate_limits`.
- Test:
  - `migrations.spec.ts` thêm khối MySQL chạy khi có `TEST_MYSQL_URL`: (1) DB trống → chạy hết → schema khớp entities (`synchronize` dry-run không còn câu SQL nào); (2) DB tạo bằng baseline rồi xoá bảng `migrations` (mô phỏng DB cũ của `synchronize`) → chạy lại không lỗi, giữ nguyên dòng dữ liệu mẫu; (3) undo được.
  - CI: job `mysql` trong `backend.yml` (service `mysql:8`) chạy migration test + toàn bộ e2e với `DB_TYPE=mysql`.
  - Local: database tạm `smartfit_mig_test` trên MySQL Homebrew, tạo rồi xoá sau khi test.
- `docs/DEPLOY_CHECKLIST.md`: trước lần deploy đầu tiên có migration, sao lưu TiDB (export) — bước an toàn, không bắt buộc về kỹ thuật.

## 5. Phần D — Tách code dùng chung khỏi Gemini

- Kiểu `PlanAi` khai báo độc lập trong `ai-provider.ts` (không còn `Pick<GeminiService, …>`).
- Prompt và hàm kiểm tra dùng chung đang nằm trong `gemini.service.ts` chuyển sang module trung lập (`plan-prompt.ts` hoặc tên tương đương); `gemini.service.ts` và `groq-plan.service.ts` cùng import từ đó. Không đổi nội dung prompt.
- Bỏ script `measure:gemini` (+ file script) khỏi `backend_api`; `ai_workspace` chuyển thí nghiệm prompt sang Groq API (`GROQ_API_KEY`), giữ typecheck trong CI.
- Gemini vẫn là provider phụ (`PLAN_AI_PROVIDER=gemini`); tài liệu ghi rõ. Test hiện có (fake Gemini server) giữ nguyên.

## 6. Ngoài phạm vi / để hỏi sau

- Logo trong app (ngôi sao) khác icon launcher (chữ S có lá).
- `DB_SSL=true` đặt `rejectUnauthorized: false` (không kiểm chứng chỉ TiDB → có thể bị MITM). Sửa cần CA của TiDB.

## 7. Thứ tự

D (refactor thuần, test cũ là lưới an toàn) → C (migration, vì A và B thêm bảng/cột) → B → A → tài liệu, PLAN, BRD 2.8.0 → CI xanh → cập nhật PR #11 và báo cáo.
