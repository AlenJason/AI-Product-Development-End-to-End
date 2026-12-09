# Kịch bản video demo SmartFit AI (3–5 phút)

Dành cho người quay (PLAN task 9.6). Quay trên bản deploy (web Vercel) hoặc APK release trỏ backend Render. Bật âm thanh micro, thu màn hình điện thoại hoặc trình duyệt ở khung dọc.

## Chuẩn bị

- Một tài khoản demo đã đăng ký sẵn: `[email demo]` / `[mật khẩu demo]`; hộp thư của email đó mở sẵn trên máy khác (để quay bước quên mật khẩu).
- Backend đã "thức": mở `https://<backend>/health` 1–2 phút trước khi quay (Render miễn phí ngủ khi không có ai dùng).
- Xoá dữ liệu app (hoặc mở cửa sổ ẩn danh trên web) để bắt đầu từ màn hình chào.
- Hồ sơ mẫu dùng xuyên suốt: nữ, 22 tuổi, 1m68, 62 kg, vận động nhẹ, mục tiêu **duy trì**, dị ứng **hải sản**, chấn thương **đau gối**.

## Các cảnh

| # | Thời lượng | Màn hình / thao tác | Lời thoại gợi ý |
|---|---|---|---|
| 1 | 0:00–0:20 | Màn hình chào | "SmartFit AI gợi ý thực đơn món Việt và bài tập tại nhà, theo chu kỳ 3 ngày và tự điều chỉnh mỗi ngày." |
| 2 | 0:20–1:00 | Bắt đầu ngay → khảo sát 3 bước với hồ sơ mẫu | "Bước 3 chọn dị ứng hải sản và đau gối. Nếu chọn giảm mỡ khi thiếu cân hay đang mang thai, app sẽ khoá lựa chọn đó." (thử chạm "Giảm mỡ" với cân nặng 42 kg để thấy bị khoá, rồi sửa lại 62 kg) |
| 3 | 1:00–1:30 | Màn tạo kế hoạch → kế hoạch ngày 1 | "Backend tính calo mục tiêu bằng công thức, rồi nhờ AI lập thực đơn và kiểm lại từng món. Không có món hải sản, không có bài bật nhảy hay quỳ gối." |
| 4 | 1:30–2:00 | Mở một món → hướng dẫn nấu → Đổi món | "Đổi một chạm sang món tương đương calo." |
| 5 | 2:00–2:20 | Mở một bài tập → Đổi bài | "Đau cơ thì đổi sang bài nhẹ hơn cùng nhóm cơ." |
| 6 | 2:20–2:40 | Tab Đi chợ → đánh dấu vài nguyên liệu | "Nguyên liệu 3 ngày gom theo nhóm, đánh dấu đã mua." |
| 7 | 2:40–3:10 | Phản hồi cuối ngày: chọn "Rất mệt", "Ăn nhiều hơn" | "Ngày mai sẽ nhẹ hơn và cân lại calo. Nếu báo chóng mặt hay đau ngực, app chỉ cho nghỉ và khuyên hỏi bác sĩ." |
| 8 | 3:10–3:40 | Đăng nhập bằng tài khoản demo → tab Lịch sử | "Đăng nhập là tuỳ chọn; đăng nhập thì lịch sử lưu trên server, xem được trên máy khác." |
| 9 | 3:40–4:20 | Đăng xuất → Đăng nhập → Quên mật khẩu? → nhận mã trong email → đặt mật khẩu mới | "Mã 6 số hết hạn sau 10 phút; đổi mật khẩu thì mọi thiết bị khác bị đăng xuất." |
| 10 | 4:20–4:40 | (Tuỳ chọn) Đăng nhập với Google | Chỉ quay khi bản deploy đã bật Google. |
| 11 | 4:40–5:00 | Quay lại màn hình kế hoạch | "Cảm ơn thầy cô đã theo dõi." |

## Lưu ý khi quay

- Không quay màn hình có email, mật khẩu thật hay dữ liệu sức khoẻ của người thật — chỉ dùng tài khoản và hồ sơ mẫu ở trên.
- AI (Groq) có thể chậm 10–30 giây hoặc trả thực đơn mẫu khi quá tải: cắt đoạn chờ khi dựng; nếu hiện cảnh báo "thực đơn mẫu", nói rõ đó là phương án dự phòng có kiểm tra.
- Bản quay thử không tiếng trên Android emulator (màn hình chào, đăng nhập, quên mật khẩu): `docs/acceptance/2026-12-10/demo-android-emulator.mp4`.
