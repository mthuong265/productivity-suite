# Productivity Suite Changelog

## v2.17.3
- **Mở cửa sổ siêu mượt trên mọi máy Linux:** Chặn timeout 80ms khi đọc HTML/Primary selection từ các app Qt/Electron như Telegram Desktop, cache clipboard vào RAM giúp `get_context_suggestions` phản hồi 0ms, bỏ nén lại PNG trùng lặp và loại bỏ double-refresh khi mở Command Palette.
- **Mochi (`v2.36.10`) — Giao diện Du Lịch Postcard mới:** Bưu thiếp pixel-art sinh động theo từng địa danh (Phú Quốc, Đà Nẵng, Đà Lạt, Sapa, Tokyo) với cảnh quan chuyển động, Mochi đeo kính râm check-in chụp ảnh, thả tim và mang quà đặc sản về nhà.
- **Tối ưu tốc độ log/sửa/chuyển task khi chat với Mochi:** Cập nhật task trực tiếp qua Rust Core (`UPDATE WHERE id = ?`, không clone, không spawn Python) và gộp AI parser + chat reply thành 1 lượt gọi duy nhất.

## v2.17.2
- **Core App (`v2.17.2`):** Tăng cường an toàn mã hóa Clipboard History (backup khi lỗi file, chặn rò rỉ dữ liệu nhạy cảm từ Password Manager sau khi Alt-Tab), khóa cập nhật nguyên tử có kiểm tra SHA-256 bắt buộc, chặn path traversal & timeout 30s cho Extension, phân trang & chống ghi đè cục bộ khi đồng bộ Notion Sticky Notes.
- **Pocket Pet 3D — Mochi (`v2.36.7`):** Sửa lỗi đồng bộ Pomodoro (`focus_pause`/`focus_resume`, chống thưởng đúp `focus_done`), chuẩn hóa thưởng Xu/XP cho mini-game & task, khóa luồng an toàn cho TV Proxy và Mochi Booth.
- **Personal KPI Task Board (`v2.3.7`) & Asset Converter (`v2.2.2`):** Sửa lỗi sửa/xóa nhầm dòng khi có task Backlog, hoàn tác Quick Add theo ID thực, hoàn thiện Google Sheets Auto-Sync và hỗ trợ preview SVG an toàn.

## v2.17.1
- **Core App v3 — Backlog (`stage = -1`):** Lưu các việc chưa làm vào Backlog mà không tính vào KPI hiện tại, kèm chu kỳ nhắc nhở thông minh theo nhịp trí nhớ (spaced reminder).
- **Hệ thống "Có gì mới" (What's New):** Xem trước danh sách tính năng mới của App & Extension trước khi bấm Update, và tự động hiển thị tóm tắt 1 lần sau khi nâng cấp xong.
- **Extension Pocket Pet 3D (Mochi `v2.36.5`):** Ra mắt **Mochi Booth 3D Photobooth** kết nối điện thoại siêu mượt qua WebSocket, bộ lọc màu phim analog kèm organic grain, zoom 100%–400% + đổi khung trực tiếp khi review, và tự động gửi ảnh đã in về điện thoại.
- **Extension Personal KPI Task Board (`v2.3.6`):** Dùng chung SQLite `core.db` với Core App & Mochi, tự động tính điểm CUR/NCR/OTD + iPMS Score A1–6, đồng bộ Google Sheets 2 chiều và tương thích phân tầng Stage/Backlog mới.

## v2.16.1
- **Clipboard History:** Lưu ảnh clipboard bất đồng bộ ổn định hơn, thêm menu chuột phải trực tiếp trên ảnh (Edit, Save, Pin, Delete).
- **Text Selection:** Thêm gợi ý dịch nhanh bằng Google Translate ngay dưới phần AI khi bôi đen văn bản.
