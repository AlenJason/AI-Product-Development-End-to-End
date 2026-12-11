# SmartFit AI – Adaptive Meal & Workout Planner

<p align="center">
  <a href="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/backend.yml">
    <img src="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/backend.yml/badge.svg" alt="Backend CI" />
  </a>
  <a href="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/frontend.yml">
    <img src="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/frontend.yml/badge.svg" alt="Frontend CI" />
  </a>
  <a href="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/ai-pr-review.yml">
    <img src="https://github.com/AlenJason/AI-Product-Development-End-to-End/actions/workflows/ai-pr-review.yml/badge.svg" alt="AI PR Code Review" />
  </a>
  <img src="https://img.shields.io/badge/Flutter-3.47.5-02569B?logo=flutter" alt="Flutter" />
  <img src="https://img.shields.io/badge/NestJS-12.x-E0234E?logo=nestjs" alt="NestJS" />
  <img src="https://img.shields.io/badge/MySQL-8.0-4479A1?logo=mysql" alt="MySQL" />
  <img src="https://img.shields.io/badge/AI_Engine-Groq_GPT--OSS--120B-F55036" alt="AI Engine" />
</p>

**Cập nhật 09/12/2026 (BRD v2.7.0, PR #11):** vá lỗ hổng đăng nhập giả trên bản deploy, thêm **Google Sign-In thật** và **Quên mật khẩu bằng mã OTP qua email**. Người deploy làm theo `docs/DEPLOY_CHECKLIST.md`.

**Cập nhật 26/10/2026:** AI runtime mặc định chuyển sang **Groq** (`openai/gpt-oss-120b`) cho tạo kế hoạch, đổi món, đổi bài và feedback. Cấu hình `GROQ_API_KEY` tại backend; xem [hướng dẫn Groq](backend_api/GROQ_TRIAL.md). Các mục Gemini phía dưới là lịch sử và phương án tương thích, không phải nhà cung cấp mặc định. Tạo kế hoạch Groq đã được người dùng chạy thành công trên app; tiến độ UI còn lại vẫn theo [roadmap](docs/PLAN.md).

Roadmap chính thức duy nhất: [docs/PLAN.md](docs/PLAN.md). Trạng thái task, bằng chứng và ưu tiên N01–N10 nằm ở đó; các changelog dưới đây là lịch sử, không thay kết quả audit hiện tại.

Đồ án môn **AI Product Development End-to-End** — Trường Đại học Công nghệ Thông tin và Truyền thông Việt - Hàn (VKU).

Ứng dụng di động gợi ý và tự động điều chỉnh thực đơn (món Việt) cùng lịch tập tại nhà theo chu kỳ **3 ngày cuốn chiếu**, dựa trên thể trạng và phản hồi hằng ngày của người dùng. Xem đầy đủ bài toán, kiến trúc hệ thống, JSON schema và roadmap tại **[BRD.md](BRD.md)**.

## Tech stack

| Thành phần | Công nghệ |
|---|---|
| Frontend | Flutter (mobile + web) |
| Backend | NestJS (TypeScript, Node.js ESM, TypeORM + MySQL) |
| AI Engine | Groq API (`openai/gpt-oss-120b`) / Gemini API kèm Fallback Engine |

## 📱 Giao diện ứng dụng (App Screenshots)

Ảnh chụp thực tế từ bản triển khai web (`https://ai-product-development-end-to-end-f.vercel.app/`):

<table>
  <tr>
    <td align="center" width="33%">
      <strong>1. Màn hình Chào mừng</strong><br />
      <img src="docs/screenshots/01_welcome.png" alt="Welcome" width="220" />
    </td>
    <td align="center" width="33%">
      <strong>2. Đăng nhập (Email &amp; Google)</strong><br />
      <img src="docs/screenshots/02_login.png" alt="Login" width="220" />
    </td>
    <td align="center" width="33%">
      <strong>3. Onboarding (Chỉ số cơ thể)</strong><br />
      <img src="docs/screenshots/03_onboarding.png" alt="Onboarding" width="220" />
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>4. Trang chủ Hôm nay</strong><br />
      <img src="docs/screenshots/04_home_today.png" alt="Home Today" width="220" />
    </td>
    <td align="center">
      <strong>5. Kế hoạch 3 ngày</strong><br />
      <img src="docs/screenshots/05_plan_3days.png" alt="3-Day Plan" width="220" />
    </td>
    <td align="center">
      <strong>6. Chi tiết món ăn &amp; Công thức</strong><br />
      <img src="docs/screenshots/06_meal_detail.png" alt="Meal Detail" width="220" />
    </td>
  </tr>
  <tr>
    <td align="center">
      <strong>7. Danh sách đi chợ &amp; Chi phí</strong><br />
      <img src="docs/screenshots/07_grocery.png" alt="Grocery Checklist" width="220" />
    </td>
    <td align="center">
      <strong>8. Phản hồi cuối ngày</strong><br />
      <img src="docs/screenshots/08_feedback.png" alt="End-of-day Feedback" width="220" />
    </td>
    <td align="center">
      <strong>9. Hồ sơ &amp; Lịch sử</strong><br />
      <img src="docs/screenshots/09_profile.png" alt="Profile &amp; Settings" width="220" />
    </td>
  </tr>
</table>

## 📚 Hệ thống Tài liệu Dự án (Documentation Index)

Dự án trang bị đầy đủ 7 danh mục tài liệu tiêu chuẩn kỹ nghệ phần mềm:

| # | Danh mục tài liệu | Đường dẫn chi tiết | Mục đích & Nội dung chính |
|---|---|---|---|
| 1 | **README.md** | [README.md](README.md) | Tổng quan dự án, hướng dẫn cài đặt và khởi chạy nhanh. |
| 2 | **Architecture Documentation** | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Sơ đồ hệ thống, mô hình Monorepo, sơ đồ ERD MySQL, cơ chế AI Fallback. |
| 3 | **Product Documentation** | [BRD.md](BRD.md) & [docs/PLAN.md](docs/PLAN.md) | Đặc tả yêu cầu nghiệp vụ v2.6.0, hồ sơ người dùng, roadmap và tiến độ thực tế. |
| 4 | **API Documentation** | [docs/API_DOCUMENTATION.md](docs/API_DOCUMENTATION.md) | Đặc tả toàn bộ REST API, JSON request/response, mã lỗi (Swagger: `/docs`). |
| 5 | **System Flowcharts** | [docs/FLOWCHARTS.md](docs/FLOWCHARTS.md) | Sơ đồ luồng dữ liệu & trình tự Mermaid: Auth, Auto-Fill Profile, AI Plan, Recipe, Feedback. |
| 6 | **Code Documentation** | [AGENTS.md](AGENTS.md) & [.agents/skills/](.agents/skills) | Quy chuẩn code (ESM `.js`, Provider, TypeORM), hợp đồng kiểm thử, kỹ năng AI. |
| 7 | **User Documentation** | [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Cẩm nang hướng dẫn sử dụng chi tiết cho người dùng cuối (Onboarding, Kế hoạch, Đổi món, Đi chợ, Feedback). |
| 8 | **Knowledge Transfer & Communication** | [docs/KNOWLEDGE_TRANSFER.md](docs/KNOWLEDGE_TRANSFER.md) | Quy chuẩn Git, Onboarding dev mới trong 10 phút, ma trận xử lý sự cố, bàn giao đồ án. |

## Cấu trúc thư mục

```
frontend_app/    Ứng dụng Flutter: Onboarding, kế hoạch 3 ngày (đổi món, đổi bài), đi chợ, hồ sơ — nối backend
backend_api/     API NestJS — generate-plan (Gemini hoặc thực đơn mẫu), đổi món, đổi bài tập, feedback, đăng nhập Google, lịch sử (SQLite)
ai_workspace/    Script Node/TS thử nghiệm prompt & schema Gemini, độc lập với backend
docs/            Kế hoạch triển khai, hướng dẫn gắn khoá, wiki nội bộ
BRD.md           Tài liệu đặc tả yêu cầu (nguồn spec chính thức)
```

Dự án chạy được ngay khi chưa có khoá nào (chế độ giả lập: thực đơn mẫu thay cho Gemini, đăng nhập bằng `mock:<email>` thay cho Google). Muốn dùng Gemini hay Google Sign-In thật: xem [docs/SETUP_CREDENTIALS.md](docs/SETUP_CREDENTIALS.md).

## Bắt đầu

### Frontend (Flutter)

```bash
cd frontend_app
flutter pub get
flutter run -d chrome   # hoặc flutter run cho thiết bị/máy ảo
flutter test            # không cần backend chạy
```

Kiểm app gọi backend thật trên máy ảo Android (tạo máy ảo trong Android Studio → Device Manager; backend chạy giả lập, `.env` không có `GEMINI_API_KEY`):

```bash
flutter test integration_test -d emulator-5554   # xoá dữ liệu đã lưu của app trên máy ảo
```

Trên máy Mac có Xcode, cùng bài kiểm đó chạy được trên macOS và iOS Simulator (không cần CocoaPods):

```bash
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer   # nếu xcode-select đang trỏ Command Line Tools
flutter test integration_test -d macos
flutter devices                                  # lấy id của iPhone Simulator, rồi: flutter test integration_test -d <id>
```

App gọi backend ở `http://localhost:3000` (máy ảo Android: `http://10.0.2.2:3000`). Chạy trên điện thoại thật thì chỉ địa chỉ máy đang chạy backend, hai máy cùng Wi-Fi:

```bash
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:3000
```

- Xem IP của máy chạy backend: `ipconfig getifaddr en0` (macOS) hoặc `ipconfig` (Windows, dòng IPv4). Backend đã nghe mọi địa chỉ mạng, không cần cấu hình thêm.
- Điện thoại vẫn báo "Không kết nối được máy chủ" → kiểm tường lửa của máy chạy backend có cho kết nối vào cổng 3000 không, và mở thử `http://<IP>:3000/health` bằng trình duyệt trên điện thoại.
- Bản web báo lỗi kết nối trong khi backend vẫn chạy → thường do CORS: trình duyệt chặn nhưng không cho app biết lý do. Khi phát triển để trống `CORS_ORIGINS` trong `backend_api/.env`; khi deploy bản web thì đặt đúng địa chỉ bản web.

### Backend (NestJS)

```bash
cd backend_api
npm install
cp .env.example .env   # để nguyên = chạy giả lập (thực đơn mẫu, mã quên mật khẩu in ra log); điền khoá = dùng thật
npm run start:dev      # http://localhost:3000, Swagger UI tại /docs; /health báo AI, google_login, password_reset
```

### AI Workspace (thử nghiệm prompt Gemini)

```bash
cd ai_workspace
npm install
cp .env.example .env   # điền GEMINI_API_KEY
npm run experiment
```

## Trạng thái dự án

Tiến độ từng bước (có checkbox) theo dõi tại **[docs/PLAN.md](docs/PLAN.md)**. Tiêu chí nghiệm thu gốc ở [BRD.md mục 9](BRD.md#9-tiêu-chí-nghiệm-thu-môn-học-rubric-checklist).

Kết quả build và test tự động của từng commit: tab [Actions](https://github.com/AlenJason/AI-Product-Development-End-to-End/actions) trên GitHub.

## Nhật ký thay đổi (Changelog)

Đối chiếu theo phiên bản BRD (mục "Phiên bản" trong [BRD.md](BRD.md)), để giảng viên/trợ giảng theo dõi tiến độ trực tiếp trên repo mà không cần đọc từng commit.

### BRD v2.8.0 — 2026-12-10 (PR #11)
- **Giới hạn đăng nhập sai:** 5 lần/15 phút (email + IP), 30 lần/15 phút (IP); gửi mã 10 lần/giờ, nhập mã sai 20 lần/giờ → 429 kèm số phút phải chờ.
- **Thu hồi phiên:** đổi hoặc đặt lại mật khẩu đăng xuất mọi thiết bị khác; máy đang đổi nhận token mới. Sai mật khẩu hiện tại không còn làm app đăng xuất.
- **MySQL/TiDB dùng migration** thay `synchronize` (giữ dữ liệu đang có); CI chạy toàn bộ e2e trên MySQL 8.4. Sửa lỗi lịch sử sắp xếp sai khi hai plan tạo trong cùng một giây.
- Tách prompt dùng chung khỏi Gemini; icon app vẽ lại theo logo của nhóm; nghiệm thu trên Android emulator (ảnh ở `docs/acceptance/2026-12-10/`).

### BRD v2.7.0 — 2026-12-09 (PR #11)
- **Bảo mật:** bản deploy cũ (`AUTH_MODE` mặc định `mock` + `ALLOW_MOCK_AUTH=true`) cho phép ai cũng lấy JWT của tài khoản khác bằng `mock:<email>`. Bỏ `ALLOW_MOCK_AUTH`; production không bao giờ nhận đăng nhập giả lập (`/auth/google` → 404) và bắt buộc `JWT_SECRET` ≥ 32 ký tự. CORS production chỉ cho đúng `CORS_ORIGINS` (bỏ mở rộng mọi `*.vercel.app`).
- **Quên mật khẩu (FR-6.5):** mã OTP 6 số qua email (Brevo), hết hạn 10 phút, sai 5 lần huỷ, gửi lại sau 60 giây, tối đa 5 mã/giờ, không lộ email có tài khoản hay không; app có bảng 2 bước với đếm ngược gửi lại.
- **Google Sign-In thật (FR-6.1, 6.2):** nút "Đăng nhập với Google" trên Android và web (`google_sign_in` 7.x), chỉ hiện khi máy chủ bật Google; cùng email = cùng tài khoản với đăng nhập mật khẩu.
- **CI:** sửa e2e lỗi `ECONNRESET` trên Node 26 và test CORS → Backend CI xanh trở lại. Thêm integration test app ↔ backend thật (chạy tay, PASS trên macOS).
- Tài liệu: `docs/SETUP_CREDENTIALS.md` mục 2–3, `docs/DEPLOY_CHECKLIST.md`, `CLAUDE.md`.

### BRD v2.6.0 — 2026-09-27
- Giai đoạn 6 — app dùng dữ liệu thật: Onboarding 3 bước (thêm tuổi, giới tính, mức vận động), màn chờ gọi API, kế hoạch 3 ngày mở đúng ngày hôm nay với đủ 3 bữa, tổng calo và macro, đổi món và đổi bài gọi API, danh sách đi chợ (đánh dấu đã mua, ẩn món đã có sẵn), tab Cá nhân sửa hồ sơ. Không còn dữ liệu viết cứng
- Nhập hạn chế mới: công tắc "Tôi có dị ứng / chấn thương / bệnh nền" → chọn từ danh sách phổ biến hoặc tự ghi — người không có hạn chế nào không phải tích gì
- An toàn: không phục vụ người dưới 18 tuổi; không cho chọn Giảm mỡ khi thiếu cân hoặc đang mang thai / cho con bú; bài tập nhẹ hơn cho người lớn tuổi, ít vận động hoặc mang thai (trước đây mọi người nhận cùng một buổi tập)
- Tên "SmartFit AI", icon và màn khởi động riêng; sửa dải đen trên thanh trạng thái Android. Kiểm thử: 89 test Flutter, 320 unit và 74 e2e backend; chạy thật trên máy ảo Android 16
- Sau khi chạy thử: cân lại đạm/tinh bột/béo của thực đơn mẫu và 21 món đổi — trước đây cả ngày ~24/53/23 (Dashboard báo tinh bột ~120%, chất béo ~69% mục tiêu), nay mỗi ngày lệch mục tiêu 25/45/30 không quá 3 điểm, kể cả khi món bị thay vì dị ứng; có test giữ tỉ lệ này. Món đổi "Xôi đậu xanh" (78% tinh bột) thay bằng "Xôi gà"
- Đo lại Gemini thật: hôm đo, API chậm gấp 2–3 lần (tắt suy nghĩ: 28–30 giây, bật: 56–63 giây) nên vượt giới hạn 20 giây và người dùng nhận thực đơn mẫu. Sửa lỗi: khi Google tự cắt vì hết giờ (504), backend trước đây vẫn gọi lại nên người dùng chờ 34 giây; nay dùng thực đơn mẫu ngay sau 20 giây
- App chạy được trên iOS Simulator và macOS (Xcode 27): bài kiểm gọi backend thật đạt 3/3 trên cả hai; tên app macOS đổi thành "SmartFit AI". Kiểm thử: 89 test Flutter, 372 unit và 74 e2e backend

### BRD v2.5.1 — 2026-09-24 → 2026-09-26
- Giai đoạn 5 — nền tảng kết nối app với backend: app Flutter có model theo đúng hợp đồng API, lớp gọi API báo lỗi bằng tiếng Việt thay vì crash (mất mạng, hết giờ, phiên hết hạn…), lưu kế hoạch và phiên đăng nhập trên máy — mở lại app vẫn xem được kế hoạch khi không có mạng. Backend bật CORS cho bản web (`CORS_ORIGINS`). Backend xuất 14 mẫu JSON thật để test hai phía cùng dùng — đổi hợp đồng mà quên cập nhật phía nào thì test phía đó đỏ. Thêm CI cho Flutter (44 test); sửa quyền mạng Android/iOS/macOS và cấu hình build Android (trước đó APK không build được sau khi thêm package lưu dữ liệu). Màn hình vẫn dùng dữ liệu mẫu tới giai đoạn 6
- Thử bằng khoá Gemini thật: tạo kế hoạch mất 37–42 giây vì model "suy nghĩ" trước khi trả lời, vượt giới hạn 15 giây nên gần như luôn rơi về thực đơn mẫu. Sửa: tắt chế độ suy nghĩ mặc định (còn 8–15 giây), giới hạn 20 giây mỗi lần gọi và 40 giây tổng; prompt ghi rõ nguyên liệu và động tác backend sẽ loại (trước đó Gemini cho cá nước ngọt khi người dùng dị ứng hải sản). Qua backend thật: `generate-plan` trả kết quả Gemini sau 14 giây
- Model mặc định đổi sang `gemini-3.5-flash` (`gemini-3.8-flash` liên tục báo quá tải); gói miễn phí chỉ cho 20 lần gọi mỗi ngày cho mỗi model — hết thì app vẫn chạy bằng dữ liệu soạn sẵn. Thêm `npm run measure:gemini` để đo lại khi đổi model

### BRD v2.5.0 — 2026-09-24
- Giai đoạn 4 — đổi món, đổi bài tập, feedback cuối ngày: `POST /api/v1/meals/swap`, `/exercises/swap`, `/feedback` (BRD mục 6.4), chạy được cả khi chưa có khoá nhờ kho 21 món Việt và 39 động tác có mức độ khó. Có khoá thì Gemini đề xuất trước, backend kiểm lại: calo ±10%, cùng nhóm cơ, không nặng hơn, tránh dị ứng và chấn thương
- Feedback: quy tắc cố định cho buổi tập ngày kế tiếp; dấu hiệu nguy hiểm (chóng mặt, khó thở, đau ngực) → ngày nghỉ kèm khuyến cáo ngừng tập, hỏi ý kiến bác sĩ, gọi 115; feedback ngày 3 tạo plan mới. Đã đăng nhập thì các thao tác này cập nhật lịch sử
- Sửa lỗi dinh dưỡng: trước đây tổng calo thực đơn mỗi ngày không được kiểm, còn thực đơn mẫu cố định khoảng 1550 kcal/ngày — thấp hơn mức chuyển hoá cơ bản (BMR) của mọi hồ sơ nam trong bộ test. Nay khoảng calo tính theo mục tiêu của từng người và thực đơn mẫu được nhân khẩu phần cho khớp (BRD NFR-4)
- Chế độ giả lập nhận ra dị ứng, chấn thương phổ biến (gõ có dấu hay không dấu) để lọc thực đơn mẫu; kết quả Gemini có nguyên liệu người dùng dị ứng bị loại. Kiểm thử: thêm 114 unit test và 22 e2e; smoke test gọi thêm 3 endpoint mới trên bản build

### BRD v2.4.0 — 2026-09-24
- Giai đoạn 3 — tài khoản & lịch sử: đăng nhập Google (`POST /api/v1/auth/google`), JWT hết hạn sau 7 ngày, lịch sử 50 kế hoạch mới nhất xem lại được trên mọi thiết bị (`GET /api/v1/plans/history`, `/:id`), dữ liệu lưu bằng SQLite + TypeORM với migration. Mặc định chạy chế độ đăng nhập giả lập (`mock:<email>`), không cần tài khoản Google Cloud; cách gắn Client ID thật ở [docs/SETUP_CREDENTIALS.md](docs/SETUP_CREDENTIALS.md) mục 2
- Tạo kế hoạch khi đã đăng nhập thì tự lưu vào lịch sử; lưu lỗi vẫn trả kế hoạch kèm cảnh báo. Kế hoạch trong lịch sử không chứa dị ứng, chấn thương hay tình trạng sức khoẻ (có test kiểm thẳng trong DB). Xem kế hoạch của tài khoản khác → 404
- Thêm `DELETE /api/v1/me` (FR-6.4): xoá tài khoản cùng toàn bộ lịch sử. Backend không khởi động nếu deploy (`NODE_ENV=production`) mà vẫn để đăng nhập giả lập, trừ khi bật cờ `ALLOW_MOCK_AUTH=true` có chủ đích
- Kiểm thử: thêm 65 unit test và 24 e2e (không test nào gọi Google hay ghi file DB thật); thêm smoke test chạy bản build như server thật trong CI, bắt được một lỗi khởi động mà toàn bộ unit test và e2e không thấy

### BRD v2.3.0 — 2026-09-24
- Chốt hợp đồng API (BRD mục 6) trước khi làm frontend. Nguyên liệu từng món có định lượng; danh sách đi chợ do server tự tính nên luôn khớp thực đơn. Bữa ăn, nhóm cơ, loại nguyên liệu dùng mã cố định. Server tự gán ID. Response có `source` (Gemini thật hay thực đơn mẫu) và `warnings`
- Hồ sơ: dị ứng, chấn thương, tình trạng sức khoẻ do người dùng tự nhập; chỉ lưu trên máy, backend không lưu và không ghi log. Calo mục tiêu không bao giờ thấp hơn BMR; mức điều chỉnh đổi thành −300 (giảm mỡ) / +250 (tăng cơ) theo thiết kế giao diện
- Feedback cuối ngày gồm 3 câu hỏi, có quy tắc riêng cho dấu hiệu nguy hiểm (chóng mặt, khó thở, đau ngực); feedback ngày 3 tạo luôn plan mới. Thêm hợp đồng cho đổi món, đổi bài tập, feedback (BRD mục 6.4) — code làm ở giai đoạn 4
- Backend: mọi kết quả Gemini được kiểm tra theo hợp đồng trước khi trả về (trước đây Gemini chỉ cần viết tên bữa ăn khác đi là lọt bước kiểm tra calo); thực đơn mẫu đủ 3 ngày; mỗi lần gọi Gemini có giới hạn 15 giây; thêm 29 test
- Giai đoạn 2 — kiểm thử backend: ma trận 18 trường hợp BMR/TDEE (tính độc lập để đối chiếu), test phần gọi Gemini bằng SDK thật với server Gemini giả (hết giờ, khoá sai, không tự gọi lại), e2e toàn luồng `generate-plan`; GitHub Actions chạy build + test mỗi lần push (Node 24 và 26), không cần khoá

### BRD v2.2.0 — 2026-09-22 → 2026-09-24
- Chốt thêm tài khoản người dùng (đăng nhập Google) và lịch sử kế hoạch xem được trên nhiều thiết bị (FR-6, FR-7); backend sẽ dùng SQLite + TypeORM. Đã có trong BRD, chưa có code
- Lập kế hoạch triển khai toàn dự án [docs/PLAN.md](docs/PLAN.md) (giai đoạn 0–9); chốt 4 điểm lệch giữa giao diện Flutter và backend (mức điều chỉnh calo, feedback cuối ngày, dữ liệu đi chợ, thông tin sức khoẻ do người dùng tự nhập)
- Giai đoạn 0: `/health` báo backend đang dùng Gemini thật hay dữ liệu mẫu; `POST /api/v1/generate-plan` trả HTTP 200 đúng như BRD; thêm hướng dẫn gắn khoá [docs/SETUP_CREDENTIALS.md](docs/SETUP_CREDENTIALS.md)
- Sửa BRD mục 7.6: host dùng SQLite phải có ổ lưu trữ bền (Render bản free xoá file DB khi service ngủ/restart)

### BRD v2.1.0 — 2026-09-22
- Chuyển tech stack backend từ FastAPI/Python sang **NestJS/TypeScript** (BRD mục 4, 6, 7, 8, 9)
- Bổ sung yêu cầu còn thiếu trong BRD: mức độ vận động để tính TDEE (FR-1.2), kiểm tra hợp lý dữ liệu dinh dưỡng AI trả về (NFR-4), không lặp tên món trong 3 ngày (FR-2.1), đồng bộ danh sách đi chợ khi đổi món (FR-4.1), quản lý API key qua `.env` (mục 4)
- Cập nhật JSON request/response schema (BRD mục 6) — thêm `activity_level`, tách schema request/response, thêm `source_meal_ids` cho từng nguyên liệu
- Dựng khung dự án `backend_api/` (NestJS): endpoint `GET /health`, `POST /api/v1/generate-plan`, validate DTO bằng `class-validator`, tính BMI/BMR/TDEE, tích hợp Gemini kèm fallback dữ liệu mẫu khi thiếu API key hoặc dữ liệu AI bất thường, Swagger UI tại `/docs`
- Dựng khung dự án `ai_workspace/`: script Node/TypeScript độc lập để thử nghiệm prompt Gemini trước khi đưa vào backend
- Khởi tạo knowledge base nội bộ `docs/knowledge/` (wiki tiếng Việt phục vụ AI agent làm việc trên dự án)
- Migrate SDK Gemini từ `@google/generative-ai` (đã bị Google khai tử) sang `@google/genai`; nâng model mặc định từ `gemini-2.5-flash` lên `gemini-3.8-flash`

### BRD v2.0.0 — 2026-09-13
- Phê duyệt BRD gốc: Flutter + FastAPI, phạm vi MVP (FR-1 → FR-3) và tính năng nâng cao (FR-4, FR-5)

### 2026-09-20
- Dựng giao diện Flutter MVP (`frontend_app/lib/screens`, `widgets`, `models`): onboarding, dashboard, grocery, loading — dùng dữ liệu mẫu, chưa nối API

### 2026-08-26 → 2026-09-12
- Khởi tạo repo, cấu trúc thư mục dự án, và tài liệu BRD ban đầu
