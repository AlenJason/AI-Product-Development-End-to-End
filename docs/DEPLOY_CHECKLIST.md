# Checklist deploy — vá đăng nhập giả, Google Sign-In, Quên mật khẩu, migration MySQL (PR #11)

Dành cho người deploy (Render + Vercel). Code đã sẵn sàng và có test; phần dưới là những việc chỉ làm được trên dashboard. Chi tiết từng bước: [SETUP_CREDENTIALS.md](SETUP_CREDENTIALS.md) mục 2–3, kiến trúc deploy: [DEPLOYMENT.md](DEPLOYMENT.md).

## 0. Làm ngay sau khi merge (bảo mật)

Bản Render đang chạy có lỗ hổng: `AUTH_MODE` mặc định `mock` + `ALLOW_MOCK_AUTH=true` → ai gửi `POST /api/v1/auth/google` với `{"id_token":"mock:<email người khác>"}` cũng nhận JWT của tài khoản đó.

- [ ] Render → service `smartfit-api` → **Environment**: **xoá** `ALLOW_MOCK_AUTH`.
- [ ] Kiểm tra `JWT_SECRET` có giá trị ngẫu nhiên ≥ 32 ký tự (không dùng chuỗi mẫu từng ghi trong DEPLOYMENT.md). Đổi `JWT_SECRET` = mọi người phải đăng nhập lại, dữ liệu không mất.
- [ ] Deploy lại (Manual Deploy → Deploy latest commit của `main`).
- [ ] Kiểm tra: `curl https://<backend>/health` có `"google_login":"disabled"` (khi chưa bật Google) và

  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" -X POST https://<backend>/api/v1/auth/google \
    -H 'content-type: application/json' -d '{"id_token":"mock:test@example.com"}'
  ```

  phải in `404`.

## 0b. Lần deploy đầu có migration MySQL (bản 2.8.0)

Backend không còn `synchronize`: lúc khởi động tự chạy migration trong `backend_api/src/database/migrations/mysql/`. Migration đầu tiên nhận ra TiDB đã có bảng (do `synchronize` tạo trước đây) nên không tạo lại, dữ liệu giữ nguyên; các migration sau thêm bảng `password_reset_codes`, `auth_rate_limits`, cột `token_version`, `password_reset_requested_at`, và đổi `plan_records.created_at` sang `datetime(3)`.

- [ ] **Sao lưu TiDB trước** (TiDB Cloud → Backup, hoặc export) — bước an toàn.
- [ ] Không chạy `scripts/sync-tidb-schema.mjs` nữa (đã xoá). Muốn chạy migration thủ công: `npm run build && npm run db:migrate` với các biến `DB_*` của TiDB.
- [ ] Render → Environment: `TRUST_PROXY_HOPS=1` (đã có trong `render.yaml`) để giới hạn đăng nhập sai đếm đúng IP người dùng. Không đặt cao hơn 1.
- [ ] Thử bật kiểm chứng chỉ TiDB: `DB_SSL_REJECT_UNAUTHORIZED=true`. Nếu backend không kết nối được DB thì xoá biến này (quay về như cũ) và báo lại.
- [ ] Kiểm tra log Render lúc khởi động có dòng chạy migration, không có lỗi; đăng nhập bằng tài khoản cũ vẫn được.

## 1. Bật "Quên mật khẩu" (Brevo)

- [ ] Tạo tài khoản Brevo, xác minh email người gửi, tạo API key ([SETUP_CREDENTIALS.md](SETUP_CREDENTIALS.md) mục 3.1).
- [ ] Render → Environment: `MAIL_MODE=brevo`, `BREVO_API_KEY=xkeysib-...`, `MAIL_FROM=<email đã xác minh>`.
- [ ] Deploy lại → `/health` có `"password_reset":"enabled"`.
- [ ] Thử trên web: Đăng nhập → Quên mật khẩu? → nhận mã → đặt mật khẩu mới.

## 2. Bật Google Sign-In

- [ ] Google Cloud → Google Auth Platform → **Clients**: tạo (hoặc dùng lại) client **Web application**; Authorized JavaScript origins thêm `https://<domain Vercel>` và `http://localhost:5000`.
- [ ] Tạo client **Android**: package `com.example.my_ai_app`, SHA-1 của keystore debug và release (`cd frontend_app/android && ./gradlew signingReport`).
- [ ] Trang **Audience**: nếu app ở trạng thái *Testing*, thêm email thành viên nhóm và người chấm vào **Test users** (hoặc Publish app).
- [ ] Render → Environment: `AUTH_MODE=google`, `GOOGLE_CLIENT_ID=<Web Client ID>` → deploy lại → `/health` có `"google_login":"enabled"`.
- [ ] Vercel → Project → Settings → Environment Variables: `GOOGLE_WEB_CLIENT_ID=<Web Client ID>` (và `API_BASE_URL` nếu backend không phải `https://smartfit-api-end-to-end.onrender.com`) → Redeploy.
- [ ] APK: `flutter build apk --release --dart-define=GOOGLE_WEB_CLIENT_ID=<Web Client ID> --dart-define=API_BASE_URL=https://<backend>`.

## 3. Nghiệm thu sau deploy

- [ ] Web: đăng ký email + mật khẩu → tạo plan → đổi món → feedback → lịch sử.
- [ ] Web và Android: Đăng nhập với Google; nếu email trùng tài khoản mật khẩu thì vào đúng tài khoản cũ.
- [ ] Quên mật khẩu với email chưa đăng ký → app vẫn báo đã gửi, không có email nào tới (cố ý).
- [ ] Ghi URL/ảnh kết quả vào `docs/PLAN.md` task 9.1–9.4.

## Giới hạn đã chấp nhận

- Đã xử lý ở bản 2.8.0: đặt lại/đổi mật khẩu đăng xuất mọi phiên cũ; giới hạn đăng nhập sai.
- MySQL dùng migration (bản 2.8.0), không còn `synchronize`. Đổi entity = thêm migration cho cả SQLite (`migrations/`) và MySQL (`migrations/mysql/`).
