# Chiến Lược Dài Hạn & Quản Trị Sản Phẩm (6–18 Tháng)

## 1. Tầm nhìn & Định vị sản phẩm

**Productivity Suite** là **Command Palette + Trợ lý thao tác nhanh chuẩn native cho Linux Desktop** (tương đương Raycast trên macOS nhưng tối ưu riêng cho quy trình làm việc thực tế tại Việt Nam & doanh nghiệp: Telex/VNI không độ trễ, Confluence, Telegram `/tg`, đồng bộ đa trình duyệt, Sticky Notes 2 chiều với Notion, sửa ảnh nhanh trong Clipboard).

## 2. Các nguyên tắc bất di bất dịch (Product Guardrails & Non-Goals)

Để sản phẩm không bao giờ rơi vào tình trạng phình to, chậm chạp hay "AI slop", mọi đề xuất tính năng mới phải vượt qua **4 cổng kiểm duyệt**:

1. **Ngân sách dung lượng:** Gói `.deb` giữ **< 8 MB** (hiện tại `4.8 MB`); không kéo framework JS nặng (React/Electron) và **không nhúng model AI cục bộ** (ONNX/LLM hàng trăm MB). Tính năng AI nếu có chỉ được phép gọi qua API tùy chọn do user tự cấu hình.
2. **Ngân sách độ trễ (SLOs):**
   - Mở cửa sổ (`Alt+Space`): **< 50 ms** đến khi nhận phím đầu tiên.
   - Gõ tìm kiếm / Telex / VNI: **0 ms** preedit lag.
   - Mở Clipboard History (200+ mục): **< 20 ms** (phân trang 30 mục + lazy ảnh).
   - Lưu Sticky Note cục bộ: **< 5 ms** (đồng bộ Notion hoàn toàn bất đồng bộ).
3. **Cô lập lỗi (Fault Isolation):** Mọi tính năng phụ (hiệu ứng sóng, dịch thuật, đồng bộ Notion, mở rộng trình duyệt) đều không được phép làm treo hoặc chặn tính năng cốt lõi (tìm app, copy clipboard, ghi chú, đóng/mở cửa sổ).
4. **Quyền riêng tư mặc định:** Không telemetry ẩn, không tài khoản bắt buộc, không lưu dữ liệu lên máy chủ bên thứ 3 nếu người dùng chưa chủ động bật.

## 3. Lộ trình phát triển 3 giai đoạn (Roadmap)

### Giai đoạn 1 — Củng cố nền móng, Settings & AI BYOK (`v2.6.x` · 1–2 tháng tới)
- **Giao diện Settings tập trung (`Ctrl+,`):** Gom toàn bộ cấu hình về 1 nơi duy nhất (`config.json` quyền `0600`): Bộ gõ mặc định (`EN`/`TLX`/`VNI`), bật/tắt Pixel Wave, giờ nhắc việc cuối ngày, cấu hình Notion Sync, cấu hình AI BYOK, bật/tắt Drop Shelf và quản lý thư mục User Extensions.
- **Tích hợp AI theo mô hình BYOK (`/ai` & Clipboard Actions):** Hỗ trợ chuẩn OpenAI-compatible (`base_url` + `api_key` + `model`) kèm preset 1 chạm (Gemini, OpenAI, OpenRouter, Ollama local), dùng `curl` + `spawn_blocking` (**+0 MB** phình gói, bảo mật key `0600`).
- **Tái cấu trúc kiến trúc nội bộ:** Tách `lib.rs` (3,447 LOC) thành 6 module (`platform_x11`, `window_lifecycle`, `media_tools`, `web_tools`, `workers`, `lib`) và tách `history-view.js` khỏi `main.js`.
- **Tự động hóa CI/CD & Phát hành:** Đã tạo `.github/workflows/release.yml` tự chạy test JS/IME/Rust và build `.deb` + `.tar.gz` + `SHA256SUMS` khi gắn tag `v*.*.*`.

### Giai đoạn 2 — Hỗ trợ đầy đủ Wayland & Dropover Shelf (`v3.0` · 3–6 tháng)
- **Kiến trúc đa Display Server (`PlatformBackend` trait — X11 + Wayland):**
  - Tự động phát hiện `$XDG_SESSION_TYPE` / `$WAYLAND_DISPLAY` để chọn `X11Backend` hoặc `WaylandBackend`.
  - **Clipboard Wayland:** Hoàn thiện `wl-copy` / `wl-paste` cho text, HTML và PNG.
  - **Windowing & Focus Wayland:** Tận dụng Unix Socket trigger hiện có (đã tương thích Wayland), bỏ qua X11-only focus hacks, hỗ trợ chuyển cửa sổ trên **Hyprland (`hyprctl`)**, **Sway (`swaymsg`)**, **KDE (`kdotool`)**, và fallback an toàn trên **GNOME Wayland** (kèm `wtype`/`ydotool` cho `/tg`).
- **Temporary Drop Shelf (kiểu Dropover):** Cửa sổ nổi gọn (`220×260px`) gom tạm file/ảnh/text để kéo thả giữa nhiều workspace/ứng dụng. Kích hoạt bằng **Mouse Wiggle khi giữ chuột trái** (event-driven trên X11 — 0% CPU lúc rảnh) kèm **phím tắt dự phòng (`Alt+D`)** chạy mượt trên cả Wayland; có công tắc bật/tắt trong Settings.
- **Kênh phân phối chuyên nghiệp:** Xuất bản **Static APT Repository** (cập nhật qua `apt upgrade`) + đóng gói **AppImage / Flatpak** cho người dùng Fedora/Arch.
- **Mở rộng Sync Hub cho Sticky Notes:** Trừu tượng hóa trait `NoteSyncProvider` (hiện đã có `NotionProvider`), sẵn sàng cắm thêm **Markdown Folder (Obsidian/Syncthing)** và **Microsoft OneNote (Graph API)**.

### Giai đoạn 3 — Hệ sinh thái Extension cho User tự viết (`v3.5+` · 6–18 tháng)
- **User Extensions (2 cấp độ — nhẹ, không cần biên dịch Rust):**
  - **Cấp 1 — Script Commands (`~/.config/productivity-suite/extensions/*.sh|py|js`):** Đọc metadata header (`@ps.title`, `@ps.keyword`, `@ps.mode`), nhận tham số từ thanh tìm kiếm, hỗ trợ xuất kết quả dạng Toast, Copy Clipboard hoặc JSON danh sách item hiển thị thẳng trong Command Palette.
  - **Cấp 2 — Mini-UI Extensions (`manifest.json` + `index.js`):** Cho phép user tự viết sub-view hoặc workflow riêng thông qua Bridge API an toàn (`ps.copy`, `ps.notify`, `ps.http`, `ps.ai`), quản lý bật/tắt & reload trực tiếp trong **Settings UI**.
- **Quicklinks & Snippets mở rộng:** Gõ từ viết tắt (`;mail`, `;sig`) hoặc mở nhanh URL nội bộ (Jira, Confluence, GitLab) kèm tham số động.

## 4. Quy chuẩn theo dõi & Phối hợp giữa các bên

| Cơ chế | Tệp / Kênh | Tần suất cập nhật |
| :--- | :--- | :--- |
| **Nhật ký kỹ thuật & kiểm chứng** | `.agents/ledger.md` | Mỗi bản phát hành (bắt buộc kèm kết quả test/build). |
| **Quyết định kiến trúc (ADR)** | `docs/adr/ADR-NNN-<slug>.md` | Mỗi khi thay đổi kiến trúc lớn (VD: hỗ trợ Wayland, thêm Sync Provider, đổi định dạng dữ liệu). |
| **Phân phiên bản SemVer** | `Cargo.toml` + `tauri.conf.json` + `.deb` | Đồng bộ tuyệt đối giữa 3 nơi: `MAJOR.MINOR.PATCH`. |

### Mẫu ADR rút gọn (dùng khi đề xuất thay đổi lớn)
```markdown
# ADR-001: [Tên quyết định]
- **Trạng thái:** Proposed / Accepted / Superseded
- **Bối cảnh:** Vấn đề cần giải quyết và ràng buộc hiệu năng/hạ tầng.
- **Quyết định:** Giải pháp được chọn.
- **Hệ quả & Đánh đổi:** Tác động tới dung lượng, RAM, bảo mật và khả năng bảo trì.
```
