# Productivity Suite Changelog

## v2.18.31
- **Drop Shelf bắt ảnh siêu nhạy như Dropover:** Kéo ảnh từ web (Facebook, X/Twitter, Pinterest, Instagram, Google Images, web dùng ảnh mới `AVIF`, `HEIC`, `SVG`, `WebP`...) hay từ Telegram/Zalo thả vào khay là nhận ngay, tự tải đúng ảnh gốc chứ không còn nhầm thành đường link khó chịu nữa.
- **Trợ lý AI thông minh hơn, không còn "chém gió" nữa:** Kêu log hay sửa task là làm thật ngay lập tức (không hỏi lại dài dòng, không bịa "đã xong" khi chưa ghi!), nhớ mạch câu chuyện xuyên suốt và tắt bớt phần suy nghĩ thừa để phản hồi nhanh gấp ~2.6× trên model NVIDIA miễn phí.
- **Mochi (`v2.39.11`) siêu vui nhộn & thuần Việt:**
  - **Mini TV** xem YouTube mượt hơn, tua video dài tẹt ga không lo đứng hình.
  - **Nút Home kiểu Nintendo Switch:** bấm 1 cái về Home, bấm thêm cái nữa quay lại đúng game, Mini TV hoặc đoạn chat đang dở.
  - **Lịch Mochi Risograph Pixel-Art Việt hóa 100%:** 12 tranh theo mùa, có Lịch Tháng lẫn **Lịch Block cầm-kéo xé giấy thật tay** kèm tiếng rách giấy cực đã!
  - **Tích hợp Âm lịch Việt Nam:** tự động nhắc nhẹ ngày Mùng 1 và Rằm vào đầu ngày.
  - Dọn dẹp & vá nhẹ vài lỗi vặt để Mochi chạy êm hơn, đi ỉa dễ dàng hơn.
- **Chạy êm ru trên cả Ubuntu Wayland lẫn X11:** Hết sạch vạch đen trên cửa sổ trong suốt, mở app đúng màn hình có con trỏ chuột, cửa sổ floating không bị ăn hiệu ứng mờ của app mẹ, và Wiggle lắc chuột từ app khác vẫn mượt mà.

## v2.18.28
- **Tương thích & ổn định đa môi trường (X11 & GNOME Wayland):**
  - Tự động đặt `GDK_BACKEND=x11` (khi chưa ghi đè và có `DISPLAY`) để hết vạch đen 1px trên cửa sổ không frame và giữ đầy đủ `skip_taskbar`, `always_on_top`, `visible_on_all_workspaces` mà không làm ảnh hưởng phiên X11 gốc.
  - Bổ sung extension cầu nối GNOME Shell `productivity-suite-wiggle@local` + DBus listener `start_wayland_gnome_wiggle_listener` (giữ nguyên nhánh X11) để hỗ trợ Wiggle mở Drop Shelf trên Wayland.
  - Bổ sung `get_gnome_wayland_cursor_position` (gọi `GetCursorPosition` qua DBus, fallback `win.cursor_position()`) để mở cửa sổ đúng màn hình có con trỏ chuột trên đa màn hình.
- **Drop Shelf — nhận ảnh từ trình duyệt (Firefox / Chrome):**
  - Ưu tiên `application/x-moz-file-promise-url` khi kéo ảnh từ Firefox để lấy đúng URL ảnh `<img>` thay vì link `<a>` bọc ngoài, kèm decode UTF-16LE/UTF-8 và chuỗi fallback MIME tự động; giữ nguyên luồng `image/png` cho Telegram/app X11.
- **Cô lập cửa sổ Floating PiP:**
  - Chạy extension floating trong process con độc lập (`--float-window <ext_id>`) với `prgname`/`WM_CLASS = productivity-suite-pip` và `conn.sync()` để không bị ăn hiệu ứng Blur my Shell của app mẹ, kèm thread `child.wait()` dọn sạch tiến trình con (tránh zombie).
- **Tăng tốc & sửa lỗi mất phản hồi AI BYOK:**
  - Lọc `ai_hint` của extension theo ngữ cảnh câu hỏi, giới hạn output tool (`table` ≤ 30 dòng, `items` ≤ 25, `text` ≤ 4,000 ký tự), rút history xuống 8 tin nhắn gần nhất và đẩy phần động (`date_ctx`) xuống cuối system prompt để tận dụng Prompt Caching.
  - Tự gửi `chat_template_kwargs: {"enable_thinking": false}` cho endpoint `integrate.api.nvidia.com` + model `nemotron` (tắt `reasoning_tokens` ẩn, tăng tốc ~2.6×).
  - Thêm `--connect-timeout 10` và nâng `--max-time` lên `90` giây.
  - Sửa bug `reqSessionId` bị chụp là `null` trước khi lưu session mới và lỗi gọi sai tên hàm `loadSavedSessions`/`persistSavedSessions` khiến phản hồi AI biến mất khi đóng cửa sổ hoặc chuyển phiên; bổ sung `pendingSessionIds` để hiện lại trạng thái `Thinking...` khi mở lại cuộc chat đang chờ.

## v2.18.3
- **Drop Shelf (Khay thả nổi kiểu Dropover):** Khi đang kéo file, ảnh, đường link hoặc đoạn chữ, chỉ cần **lắc nhẹ con trỏ chuột** là khay nổi sẽ hiện ra ngay bên cạnh để bạn gom tạm nhiều thứ cùng lúc mà không bị gián đoạn công việc. Bấm nút `⌄` để xem danh sách, nén/chuyển đổi nhanh ảnh·PDF·Word, hoặc kéo thả ngược ra bất kỳ ứng dụng nào. Có thể bật/tắt tính năng này trong **Settings → General → Drop Shelf**.
- **Mochi Booth 3D Photobooth & Du Lịch Postcard (Pocket Pet 3D — Mochi):** Gõ `pet3d` để mở Mochi. Vào mục **Booth** để quét mã QR bằng điện thoại, chụp ảnh với bộ lọc màu phim analog, zoom 400% và gửi ảnh in thẳng về máy; hoặc cho Mochi đi **Du Lịch** ngắm bưu thiếp pixel-art động (Phú Quốc, Đà Lạt, Sapa, Tokyo, Đà Nẵng), check-in thả tim và mang quà đặc sản về nhà.
- **Quản lý công việc & Backlog thông minh (Core v3 + KPI Task Board):** Lưu các việc chưa làm vào **Backlog** để không ảnh hưởng KPI hiện tại kèm nhắc nhở theo nhịp trí nhớ, đồng bộ Google Sheets 2 chiều và chat trực tiếp với Mochi để ghi nhận/cập nhật task tức thì.
- **Hệ thống "Có gì mới" (What's New):** Xem nhanh các tính năng mới của App & Extension trước khi nâng cấp ngay trong **Settings → Updates**.
- **Tinh chỉnh & tối ưu nhẹ nhàng:** Cập nhật biểu tượng bánh răng mới cho **Preferences & Settings**; tối ưu trải nghiệm mở cửa sổ mượt mà hơn và sửa một số lỗi nhỏ để app chạy êm ái, để Mochi có chỗ ngủ thật ngon mỗi khi bạn nghỉ tay.

## v2.18.2
- **Sửa lỗi crash GNOME Shell khi khóa màn hình (`BadWindow` / "Oh no! Something has gone wrong."):**
  - Bỏ tạo sẵn cửa sổ `shelf` ẩn (`prewarm_shelf_window`) và bỏ `gtk_win.realize()` khi cửa sổ chưa map (chỉ khởi tạo Drop Shelf khi thực sự cần dùng).
  - Bổ sung `hide_shelf_window_safe` để đóng popup menu GTK3 và tắt `always_on_top` / `visible_on_all_workspaces` trước khi ẩn cửa sổ `shelf`.
  - Theo dõi tín hiệu khóa màn hình `org.gnome.ScreenSaver.ActiveChanged` trên DBus để tạm dừng quét X11 wiggle và tự động ẩn Drop Shelf an toàn khi khóa máy.
  - Dùng `pkill -x productivity-suite` trong `install.sh` để dọn sạch process cũ khi nâng cấp.

## v2.18.1
- **Sửa lỗi mở file từ Spotlight File Search:** Cho phép `open_clipboard_url` mở đường dẫn file/thư mục cục bộ hợp lệ đang tồn tại trên máy thay vì báo `Blocked unsupported URL scheme.`.

## v2.18.0
- **Drop Shelf (kiểu Dropover):** Lắc nhẹ con trỏ khi đang kéo file, ảnh, link hoặc văn bản để bật khay nổi lưu tạm không cướp focus, ăn theo nền kính mờ Blur My Shell và hỗ trợ kéo thả ngược ra các app Linux qua Native GTK3 Drag-Out.
- **Tích hợp Asset Studio & Clipboard:** Hỗ trợ kéo ảnh từ Clipboard History / web / PWA (hoặc dán nhanh `Ctrl+V`), nén/convert ảnh, PDF, Word trực tiếp từ menu `⌄` (lưu ngay cạnh file gốc hoặc `~/Downloads` kèm nút mở thư mục chứa file).
- **Cài đặt Wiggle trong Settings:** Thêm nút bật/tắt `Drop Shelf (Lắc chuột khi kéo)` trong **Settings → General**, đồng bộ 2 chiều với menu trên Drop Shelf.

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
