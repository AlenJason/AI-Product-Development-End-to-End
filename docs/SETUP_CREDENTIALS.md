# Hướng dẫn gắn khoá thật (Groq, Google Sign-In, email quên mật khẩu, Gemini tương thích)

**Cập nhật 26/10/2026:** AI mặc định chuyển sang Groq. Tạo khóa tại https://console.groq.com/keys, lưu `GROQ_API_KEY` trong backend_api/.env, đặt `PLAN_AI_PROVIDER=groq`, `GROQ_MODEL=openai/gpt-oss-120b`. Không đưa khóa vào Flutter. Restart backend sau khi đổi env. Hướng dẫn thử thật và timeout tại [GROQ_TRIAL.md](../backend_api/GROQ_TRIAL.md). Mục Gemini bên dưới chỉ áp dụng khi chủ đích chọn lại provider Gemini; Google Sign-In không thay đổi.

Provider AI mặc định là **Groq**. Khi chưa cấu hình khóa hoặc không nhận được kết quả hợp lệ, backend dùng dữ liệu dự phòng theo validation; chế độ đăng nhập demo `AUTH_MODE=mock` là cấu hình riêng. Mục Gemini bên dưới là hướng dẫn tương thích khi chọn `PLAN_AI_PROVIDER=gemini`, không mô tả provider mặc định.

| Dịch vụ | Trạng thái trong code | Hướng dẫn |
|---|---|---|
| Gemini API | Đã có | [Mục 1](#1-gemini-api-key) |
| Google Sign-In — backend | Đã có | [Mục 2](#2-google-sign-in) |
| Google Sign-In — Flutter (Android, web) | Đã có (09/12/2026) | [Mục 2.3b](#23b-cấu-hình-app-flutter) |
| Email mã quên mật khẩu (Brevo) | Đã có (09/12/2026) | [Mục 3](#3-email-mã-quên-mật-khẩu-brevo) |

---

## 1. Gemini API key

### 1.1. Lấy key

1. Vào [aistudio.google.com/apikey](https://aistudio.google.com/apikey), đăng nhập bằng tài khoản Google.
2. Bấm **Create API key**. Khi được hỏi, chọn hoặc tạo một Google Cloud project.
3. Copy key vừa tạo.

> **Key tạo trước 28/05/2026 có thể không dùng được nữa.** Từ ngày đó, key mới tạo trên AI Studio là loại *auth key*; trong tháng 9/2026 Gemini API bắt đầu từ chối key loại *Standard*. Nếu nhóm đang dùng một key cũ, xem cột **Key Type** trên trang API Keys — nếu ghi "Standard" thì tạo key mới. Code không cần sửa gì, chỉ thay giá trị trong `.env`.

### 1.2. Điền key vào backend

```bash
cd backend_api
cp .env.example .env   # bỏ qua nếu đã có file .env
```

Mở `backend_api/.env` và điền:

```
GEMINI_API_KEY=<key vừa copy>
GEMINI_MODEL=gemini-3.5-flash
GEMINI_THINKING=off
GEMINI_TIMEOUT_MS=20000
GEMINI_TOTAL_TIMEOUT_MS=40000
```

Ba dòng cuối là giá trị mặc định, bỏ đi cũng được — nhưng nếu `.env` của bạn copy từ bản cũ có `GEMINI_MODEL=gemini-3.8-flash` hay `GEMINI_TIMEOUT_MS=15000` thì phải sửa hoặc xoá, vì giá trị trong `.env` thắng giá trị mặc định:

- `GEMINI_THINKING` — mức "suy nghĩ" của model trước khi trả lời: `off` (mặc định, tạo plan 8–15 giây), `low` (18–27 giây), `default` (model tự quyết, 37–42 giây). Số đo ngày 24/09/2026 với `gemini-3.5-flash`.
- `GEMINI_TIMEOUT_MS` — giới hạn mỗi lần gọi (ms); `GEMINI_TOTAL_TIMEOUT_MS` — giới hạn tổng cả lần gọi lại. Hết giờ thì backend dùng dữ liệu soạn sẵn ngay.
- **Hạn mức gói miễn phí: 20 lần gọi mỗi ngày cho mỗi model.** Tạo plan tốn 1–2 lần, đổi món/đổi bài/feedback mỗi thao tác 1–2 lần. Hết hạn mức thì app vẫn chạy bằng dữ liệu soạn sẵn.

`GEMINI_BASE_URL` trong `.env.example` chỉ dùng khi chạy test với server Gemini giả — **để trống** khi dùng thật, nếu không backend sẽ gửi request (kèm khoá) tới địa chỉ đó thay vì Google.

Sau đó **khởi động lại backend** (Ctrl+C rồi chạy lại `npm run start:dev`). Backend chỉ đọc `.env` lúc khởi động; chế độ watch tự khởi động lại khi sửa code nhưng **không** khi sửa `.env`.

### 1.3. Kiểm tra

1. Mở `http://localhost:3000/health`. Kết quả phải có `"gemini":"configured"`.
   Trường này chỉ cho biết backend **đã thấy** key, chưa chắc key hợp lệ.
2. Gọi thử `POST /api/v1/generate-plan` trên Swagger (`http://localhost:3000/docs`) và xem trường `source` trong kết quả:
   - `"source": "gemini"` → Gemini thật đã trả kết quả hợp lệ.
   - `"source": "sample"` → backend đã dùng thực đơn mẫu. Xem terminal đang chạy backend để biết lý do: dòng `Lỗi khi gọi Gemini (lần 1, tạo kế hoạch): …` (khoá sai, hết hạn mức, model sai, hết giờ) hoặc `Kết quả Gemini không đạt hợp đồng (lần 1, tạo kế hoạch): …` (Gemini trả sai định dạng hay số liệu; backend tự gọi lại một lần). App vẫn chạy bình thường vì backend tự dùng dữ liệu mẫu.

   Đổi món, đổi bài tập và cân đối món ăn sau feedback ghi log cùng dạng, với tên thao tác tương ứng (`đổi món`, `đổi bài tập`, `cân đối món ăn`). Khi Gemini không dùng được, đổi món và đổi bài tập lấy từ kho soạn sẵn; cân đối món ăn thì giữ nguyên món và app nhận một câu cảnh báo.

### 1.4. Thử key nhanh bằng `ai_workspace/`

Cách nhanh nhất để biết key có dùng được không, vì lỗi hiện thẳng trên terminal thay vì bị fallback che đi:

```bash
cd ai_workspace
cp .env.example .env   # điền GEMINI_API_KEY giống như ở backend
npm install            # lần đầu
npm run experiment
```

Script in ra prompt, JSON Gemini trả về, và kết quả kiểm tra khoảng calo từng bữa.

### 1.5. Lỗi thường gặp

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| `/health` vẫn báo `"fallback"` | Chưa khởi động lại backend; file `.env` đặt sai chỗ (phải là `backend_api/.env`); gõ sai tên biến | Kiểm tra lại đường dẫn và tên biến, khởi động lại |
| Log báo `API key not valid` | Copy thiếu ký tự, hoặc key đã bị xoá | Copy lại hoặc tạo key mới |
| Log báo lỗi xác thực/quyền truy cập dù key copy đúng | Key loại *Standard* đã bị từ chối (xem lưu ý ở mục 1.1) | Tạo key mới trên AI Studio |
| Log báo `429 RESOURCE_EXHAUSTED` … `limit: 20` | Hết 20 lần gọi/ngày của model đó (gói miễn phí) | Đợi sang ngày hôm sau, hoặc đổi `GEMINI_MODEL` sang model khác (hạn mức tính riêng từng model), hoặc bật thanh toán cho project; trong lúc đó backend vẫn trả dữ liệu soạn sẵn |
| Log báo `429` nhưng vài phút sau lại chạy | Vượt giới hạn số lần gọi mỗi phút | Chờ khoảng 1 phút |
| Log báo `503 UNAVAILABLE` … `high demand` | Model đang quá tải phía Google (gặp nhiều với `gemini-3.8-flash`) | Thử lại sau, hoặc dùng `GEMINI_MODEL=gemini-3.5-flash` |
| Log báo `400` … `Thinking level … is not supported` | Model không hỗ trợ mức suy nghĩ đã chọn | Đổi `GEMINI_THINKING` (ví dụ `off`) |
| Log báo model không tồn tại | `GEMINI_MODEL` sai tên | Xem tên model tại [ai.google.dev/gemini-api/docs/models](https://ai.google.dev/gemini-api/docs/models) |
| Log báo `Gemini không phản hồi sau 20000 ms` | Model suy nghĩ lâu (`GEMINI_THINKING` khác `off`) hoặc mạng chậm | Đặt `GEMINI_THINKING=off`; nếu vẫn thường xuyên hết giờ, tăng `GEMINI_TIMEOUT_MS` và `GEMINI_TOTAL_TIMEOUT_MS` rồi khởi động lại backend |
| Log báo `Kết quả Gemini không đạt hợp đồng` lặp lại nhiều lần | Prompt chưa đủ chặt với model đang dùng | Thử prompt bằng `ai_workspace/` (mục 1.4), chỉnh rồi chép sang `backend_api/src/plan/gemini.service.ts` |

### 1.6. Đo lại khi đổi model hoặc mức suy nghĩ

Script `npm run measure:gemini` đã bị bỏ (10/12/2026) vì Groq là provider mặc định. Muốn thử prompt với AI thật, dùng `cd ai_workspace && npm run experiment` (gọi Groq qua đúng prompt và bước kiểm của backend).

### 1.7. Quay lại chế độ giả lập

Để trống `GEMINI_API_KEY=` trong `.env`, khởi động lại backend. `/health` sẽ báo `"fallback"`.

### 1.8. Bảo mật key

- Key chỉ được nằm trong `backend_api/.env` và `ai_workspace/.env`. Cả hai file đã nằm trong `.gitignore`; trước khi commit vẫn nên chạy `git status` để chắc `.env` không xuất hiện.
- **Không bao giờ đặt key trong app Flutter.** App gọi backend, backend mới gọi Gemini. Key đặt trong app web/mobile có thể bị lấy ra từ file cài đặt.
- Lỡ để lộ key (commit nhầm, gửi qua chat, chụp màn hình): tạo key mới, cập nhật `.env`, rồi xoá key cũ trên trang API Keys. Chỉ xoá commit là không đủ, vì lịch sử Git vẫn giữ key.
- Khi deploy (PLAN.md giai đoạn 9): khai báo biến môi trường trong trang cấu hình của host, không upload file `.env`.

---

## 2. Google Sign-In

### 2.1. Chế độ giả lập (mặc định)

Backend mặc định chạy `AUTH_MODE=mock`: `POST /api/v1/auth/google` nhận `{"id_token": "mock:<email>"}` (ví dụ `mock:sv@vku.edu.vn`) thay cho token Google thật. Phần còn lại chạy thật: tạo tài khoản trong file DB, phát JWT, lưu và xem lịch sử. Không cần tài khoản Google Cloud.

Thử trên Swagger (`http://localhost:3000/docs`):

1. `POST /api/v1/auth/google` với `{"id_token": "mock:sv@vku.edu.vn"}` → copy `access_token`.
2. Bấm **Authorize** (góc trên bên phải), dán `access_token`, bấm **Authorize**.
3. Gọi `POST /api/v1/generate-plan`, rồi `GET /api/v1/plans/history` → thấy plan vừa tạo.

> Ở chế độ giả lập, ai gửi `mock:<email>` cũng đăng nhập được thành email đó (kể cả tài khoản đăng ký bằng mật khẩu) và đọc được lịch sử của người đó. Vì vậy khi `NODE_ENV=production` mà vẫn để `AUTH_MODE=mock`, backend vẫn khởi động nhưng **tắt hẳn** `POST /api/v1/auth/google` (trả 404, `/health` báo `"google_login":"disabled"`) — chỉ còn đăng nhập email + mật khẩu. Biến `ALLOW_MOCK_AUTH` đã bị bỏ (09/12/2026): bản deploy cũ đặt biến này nên ai cũng chiếm được tài khoản người khác.

### 2.2. Tạo OAuth Client ID

1. Mở trang **Clients** của Google Auth Platform: [console.developers.google.com/auth/clients](https://console.developers.google.com/auth/clients). Chọn hoặc tạo một project (có thể dùng chung project với Gemini).
2. Nếu được yêu cầu, điền trang **Branding** (tên app, email hỗ trợ). Phạm vi mặc định cho đăng nhập là đủ, không cần thêm scope nào.
3. Bấm **Create client**, chọn **Web application**. Ở **Authorized JavaScript origins**, thêm địa chỉ chạy Flutter web khi phát triển: `http://localhost` và `http://localhost:<cổng>`. Nên chạy Flutter web ở cổng cố định, ví dụ `flutter run -d chrome --web-port 5000`.
4. Copy **Client ID**, dạng `1234567890-abc123def456.apps.googleusercontent.com`.
5. Trang **Audience**: khi app còn ở trạng thái *Testing*, chỉ các tài khoản trong danh sách **Test users** đăng nhập được. Thêm email của các thành viên nhóm và người chấm demo.

Client ID không phải bí mật (nó nằm sẵn trong app). **Client secret** thì là bí mật — backend không cần nó, đừng copy vào `.env` hay vào app.

Cho bản web đã deploy, thêm vào **Authorized JavaScript origins** địa chỉ Vercel của app (ví dụ `https://ai-product-development-end-to-end-f.vercel.app`). Cho Android, tạo thêm một client loại **Android** (mục 2.3b). App xin ID Token cho **Web Client ID** (`serverClientId` trên Android), nên backend chỉ cần Web Client ID.

### 2.3. Điền vào backend

Mở `backend_api/.env`:

```
AUTH_MODE=google
GOOGLE_CLIENT_ID=<Web Client ID vừa copy>
JWT_SECRET=<chuỗi ngẫu nhiên, ít nhất 32 ký tự>
JWT_EXPIRES_IN=7d
```

Tạo `JWT_SECRET`:

```bash
openssl rand -base64 48
# hoặc, không có openssl:
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64'))"
```

- `GOOGLE_CLIENT_ID` nhận nhiều giá trị cách nhau dấu phẩy, khi app gửi ID Token cấp cho nhiều Client ID khác nhau (ví dụ Web và iOS).
- Đổi `JWT_SECRET` thì mọi phiên đăng nhập cũ hết hiệu lực: người dùng phải đăng nhập lại, dữ liệu không mất.
- `DATABASE_PATH` (mặc định `database.sqlite`, tính từ thư mục chạy backend) là file chứa tài khoản và lịch sử. File này đã nằm trong `.gitignore`.
- Bản web của app chạy ở địa chỉ khác backend nên cần CORS. Khi phát triển, để trống `CORS_ORIGINS` (cho `localhost` mọi cổng). Khi deploy bản web, đặt `CORS_ORIGINS=https://<địa chỉ bản web>` — cùng địa chỉ khai báo ở "Authorized JavaScript origins" của Web Client ID (giai đoạn 8). Để trống khi `NODE_ENV=production` thì chỉ app mobile gọi được.

Khởi động lại backend. Thiếu `GOOGLE_CLIENT_ID`, hoặc `JWT_SECRET` ngắn hơn 32 ký tự → backend dừng ngay lúc khởi động và in lý do.

### 2.3b. Cấu hình app Flutter

App đọc Web Client ID lúc build: `--dart-define=GOOGLE_WEB_CLIENT_ID=<Web Client ID>`. Không có biến này → nút Google ẩn, app vẫn dùng email + mật khẩu.

- **Web:** `flutter run -d chrome --web-port 5000 --dart-define=GOOGLE_WEB_CLIENT_ID=...`. Trên Vercel, đặt biến môi trường `GOOGLE_WEB_CLIENT_ID` của project — `vercel-build.sh` tự truyền vào lệnh build.
- **Android:** trên Google Cloud tạo client loại **Android**: package name `com.example.my_ai_app` (xem `applicationId` trong `android/app/build.gradle.kts`) + SHA-1 của keystore ký app (`cd android && ./gradlew signingReport`; bản debug và release có SHA-1 khác nhau — thêm cả hai). Client Android không cần điền vào đâu cả; build APK với `--dart-define=GOOGLE_WEB_CLIENT_ID=<Web Client ID>`.
- Nút chỉ hiện khi máy chủ báo `"google_login":"enabled"` trong `/health` (tức `AUTH_MODE=google`).

### 2.4. Kiểm tra

1. `http://localhost:3000/health` phải có `"auth_mode":"google"`.
2. Gửi `POST /api/v1/auth/google` với `{"id_token": "abc"}` → 401, và terminal backend có dòng `Từ chối Google ID Token: Wrong number of segments in token`. Nghĩa là backend đang xác minh bằng Google và không còn nhận `mock:`.
3. Mở app (build có `GOOGLE_WEB_CLIENT_ID`) → **Đăng nhập** → **Đăng nhập với Google** → chọn tài khoản → vào được app. Nếu email này đã đăng ký bằng mật khẩu, đó là cùng một tài khoản.

### 2.5. Lỗi thường gặp

| Hiện tượng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Backend dừng lúc khởi động: `AUTH_MODE=google cần GOOGLE_CLIENT_ID` hoặc `cần JWT_SECRET dài ít nhất 32 ký tự` | Thiếu hoặc sai biến trong `.env` | Điền theo mục 2.3 |
| Backend dừng: `NODE_ENV=production cần JWT_SECRET dài ít nhất 32 ký tự` | Deploy thiếu `JWT_SECRET` | Đặt `JWT_SECRET` (Render: `generateValue: true` đã có trong `render.yaml`) |
| App không hiện nút Google | Build thiếu `GOOGLE_WEB_CLIENT_ID`, hoặc `/health` báo `google_login` khác `enabled` | Xem mục 2.3 và 2.3b |
| Web: Google báo `origin_mismatch` | Địa chỉ web chưa có trong Authorized JavaScript origins | Thêm đúng địa chỉ (cả `https://`) |
| Android: `Đăng nhập Google chưa được cấu hình đúng` | Chưa có client Android với đúng package + SHA-1 | Mục 2.3b |
| Đăng nhập trả 401, log: `Wrong recipient, payload audience != requiredAudience` | ID Token được cấp cho một Client ID khác với `GOOGLE_CLIENT_ID` | Thêm Client ID đó vào `GOOGLE_CLIENT_ID`, hoặc sửa `serverClientId` phía Flutter |
| 401, log: `Token used too late` | ID Token Google đã hết hạn (khoảng 1 giờ), hoặc đồng hồ máy chạy backend bị lệch | App lấy token mới rồi gửi ngay; kiểm tra giờ hệ thống |
| 401 `Tài khoản Google chưa xác minh email` | Tài khoản Google chưa xác minh email | Dùng tài khoản khác |
| Không đăng nhập được bằng một tài khoản cụ thể | App đang ở trạng thái *Testing*, tài khoản chưa có trong **Test users** | Thêm vào trang **Audience** |
| Mọi API cần đăng nhập trả 401 sau khi khởi động lại hoặc deploy lại | Đã đổi `JWT_SECRET`; hoặc file DB bị xoá (host không có ổ lưu trữ bền) | Đăng nhập lại. Nếu mất cả lịch sử, xem lại nơi deploy ([PLAN.md](PLAN.md) bước 9.1) |

### 2.6. Quay lại chế độ giả lập

Đặt `AUTH_MODE=mock` (hoặc xoá dòng đó), khởi động lại backend. Khi phát triển, `mock:<email>` đăng nhập được vào đúng tài khoản có email đó; trên production thì đường này bị tắt (mục 2.1).

### 2.7. Bảo mật

- `JWT_SECRET` bảo vệ giống khoá Gemini (mục 1.8): chỉ nằm trong `.env`, không commit; khi deploy thì khai báo trên trang cấu hình của host.
- Không commit file DB (`*.sqlite`) — nó chứa email và tên người dùng thật.
- JWT chỉ chứa id người dùng. Log của backend không ghi token hay email khi từ chối đăng nhập.

---

## 3. Email mã quên mật khẩu (Brevo)

Chức năng "Quên mật khẩu?" gửi mã 6 số qua email (hết hạn 10 phút, sai 5 lần thì huỷ, gửi lại sau 60 giây, tối đa 5 mã/giờ).

| `MAIL_MODE` | Hành vi |
|---|---|
| `log` (mặc định) | Khi phát triển: in `[DEV] Mã đặt lại mật khẩu cho <email>: <mã>` ra terminal backend. Trên production không bao giờ in mã → chức năng tắt, `/forgot` trả 503 và `/health` báo `"password_reset":"disabled"` (app ẩn link). |
| `brevo` | Gửi thật qua Brevo Transactional Email API (HTTP, không dùng cổng SMTP — Render free chặn được thì vẫn chạy). Gói miễn phí 300 email/ngày. |

### 3.1. Tạo khoá Brevo

1. Đăng ký tại [brevo.com](https://www.brevo.com/) (miễn phí).
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: nhập email người gửi (ví dụ Gmail của nhóm) và bấm link xác minh Brevo gửi tới email đó.
3. **SMTP & API → API Keys → Generate a new API key** → copy (dạng `xkeysib-...`). Đây là **bí mật**.

### 3.2. Điền vào backend

```
MAIL_MODE=brevo
BREVO_API_KEY=xkeysib-...
MAIL_FROM=<email người gửi đã xác minh ở bước 2>
```

Thiếu `BREVO_API_KEY` hoặc `MAIL_FROM` khi `MAIL_MODE=brevo` → backend dừng lúc khởi động và nói thiếu biến nào. Trên Render: khai báo ba biến này ở **Environment** (đừng ghi khoá vào `render.yaml`).

### 3.3. Kiểm tra

1. `/health` có `"password_reset":"enabled"`.
2. Trong app: **Đăng nhập → Quên mật khẩu?** → nhập email đã đăng ký → nhận email "SmartFit AI — Mã đặt lại mật khẩu" (xem cả thư mục Spam lần đầu) → nhập mã + mật khẩu mới → vào được app.
3. Nhập email chưa đăng ký → app vẫn báo "đã gửi" (cố ý: không lộ email nào có tài khoản) nhưng không có email nào được gửi.

### 3.4. Lỗi thường gặp

| Hiện tượng | Nguyên nhân | Cách xử lý |
|---|---|---|
| App báo đã gửi nhưng không có email; log backend `Gửi email đặt lại mật khẩu thất bại` | Khoá Brevo sai/bị khoá, hoặc `MAIL_FROM` chưa xác minh (email gửi ở chế độ nền nên `/forgot` vẫn trả 200; mã bị huỷ) | Kiểm tra mục 3.1; xem **Transactional → Logs** trên Brevo |
| Không nhận được email | Rơi vào Spam, hoặc đang trong 60 giây chờ / đã đủ 5 mã trong giờ | Xem Spam; chờ rồi bấm "Gửi lại mã" |

Từ bản 2.8.0: đặt lại mật khẩu đăng xuất mọi phiên cũ; gửi mã tối đa 10 lần/giờ và nhập mã sai tối đa 20 lần/giờ cho mỗi IP.

## 4. TiDB: kiểm chứng chỉ TLS

`DB_SSL=true` mã hoá kết nối tới TiDB; `DB_SSL_REJECT_UNAUTHORIZED=true` bật thêm kiểm chứng chỉ máy chủ (chống nghe lén giữa Render và TiDB). Mặc định `false` để giữ hành vi bản deploy cũ. Bật lên mà backend không kết nối được DB → xoá biến để quay lại.
