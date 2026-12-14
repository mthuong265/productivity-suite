# Kiến Trúc Hệ Thống — Productivity Suite (`v2.5.3`)

## 1. Tổng quan kiến trúc (System Topology)

Productivity Suite được xây dựng theo mô hình **Hybrid Native-Shell**: lõi xử lý hệ thống, I/O, IPC và đồng bộ viết bằng **Rust + Tauri v2**; lớp giao diện dùng **HTML/CSS/Vanilla ES Modules** thuần (không bundler, không framework runtime) chạy trên WebKit2GTK 4.1.

```mermaid
flowchart LR
  subgraph OS["Linux Desktop (Ubuntu GNOME / Mint Cinnamon X11)"]
    Hotkey["Global Hotkey / CLI Triggers\n(productivity-suite-toggle, --history, --sticky)"]
    X11["X11 / GTK3 / Tray\n(x11rb, wmctrl, xdotool, notify-send)"]
    Ext["Browser Extension v1.7.4\n(Chrome, Coc Coc, Brave, Firefox .xpi)"]
  end

  subgraph Core["Rust + Tauri v2 Core (4.8 MB Binary)"]
    Lock["Single-Instance Lock + Unix Socket\n($XDG_RUNTIME_DIR/productivity-suite.sock)"]
    Cmds["Tauri IPC Commands & AppState"]
    Crates["Workspace Crates\n(core-clipboard, core-history, core-context,\nmod-launcher, mod-md2conf)"]
    Workers["Background Workers\n(Clipboard Watcher, Reminder 15s,\nNotion Auto-Sync 20s, Tab Bridge :47891)"]
  end

  subgraph UI["WebKit2GTK 4.1 UI (Zero-Dependency ES Modules)"]
    MainJS["main.js (Palette, History, Compress, Translate)"]
    StickyJS["sticky-board.js (3-Col Board + Notion UI)"]
    ImgEd["image-editor.js (Canvas 2D Crop + Annotate)"]
    Telex["telex.js (Zero-Latency Telex & VNI IME)"]
    Wave["pixel-wave.js (60fps Dithered Canvas Wave)"]
  end

  subgraph Data["Local Storage & External APIs"]
    LocalFS["~/.local/share/productivity-suite/\n(history, sticky_notes.json [0600], usage)"]
    Notion["Notion REST API (2022-06-28)\n(2-Way Sync, Optional)"]
    Dict["Translation & Dict APIs\n(MyMemory / Google / DictionaryAPI)"]
  end

  Hotkey --> Lock --> Cmds
  Ext -- "HTTP 127.0.0.1:47891" --> Workers
  Cmds <--> Crates
  Cmds <--> X11
  Cmds <--> UI
  Workers <--> LocalFS
  Workers <--> Notion
  Cmds --> Dict
```

## 2. Phân bố mã nguồn hiện tại (`13,484 LOC`)

| Lớp / Thành phần | Tệp / Crate | Số dòng (LOC) | Trách nhiệm chính |
| :--- | :--- | ---: | :--- |
| **Rust Core Crates** | `crates/core-clipboard` | 132 | Đọc/ghi clipboard text, HTML, PNG (`arboard`, `image`, `xclip`/`wl-paste`). |
| | `crates/core-history` | 274 | Lưu trữ lịch sử clipboard bền vững (text, HTML, PNG file). |
| | `crates/core-context` | 772 | Gợi ý ngữ cảnh thông minh, tìm file cục bộ kiểu Spotlight, lưu frecency. |
| | `crates/mod-launcher` | 403 | Quét `.desktop` Linux, giải mã icon ứng dụng. |
| | `crates/mod-md2conf` | 353 | Chuyển đổi Markdown → Confluence Rich Text HTML. |
| **Tauri App Backend** | `app/src-tauri/src/main.rs` | 43 | Khóa single-instance, ép biến môi trường Linux (`GTK_IM_MODULE`, `WEBKIT_DISABLE_DMABUF_RENDERER`). |
| | `app/src-tauri/src/lib.rs` | **3,447** | *(Nợ kỹ thuật — cần tách)* X11 focus/windowing, tray, commands, nén PDF/PNG, dịch, Telegram, workers. |
| | `app/src-tauri/src/notion_sync.rs` | 968 | Đồng bộ Notion 2 chiều (schema cache, xóa block song song, flusher chống lệch đồng hồ). |
| | `app/src-tauri/src/sticky_notes.rs` | 376 | Lưu trữ Sticky Notes, cấu hình nhắc việc & cấu hình Notion (`0600`). |
| | `app/src-tauri/src/tab_bridge.rs` | 317 | HTTP server nội bộ `127.0.0.1:47891` nhận tab từ Extension, lọc trùng & lọc PWA. |
| **Frontend UI** | `app/ui/main.js` | **2,211** | *(Nợ kỹ thuật — cần tách)* Router view, Command Palette, History phân trang, Translate, Compress. |
| | `app/ui/styles.css` | **1,705** | Hệ thống theme đơn sắc trong suốt (Blur my Shell + solid fallback). |
| | `app/ui/sticky-board.js` | 707 | Bảng Sticky Notes 3 cột, Live Block Editor, Reminder & Notion drawer. |
| | `app/ui/image-editor.js` | 504 | Trình sửa ảnh Canvas 2D (Crop, Arrow, Rect, Blur/Mosaic, Text, Undo). |
| | `app/ui/telex.js` | 384 | Bộ gõ tiếng Việt nội tuyến không độ trễ (Telex + VNI). |
| | `app/ui/lucide-animated.js` | 349 | Web Component `<lucide-icon>` tự gói, không cần CDN. |
| | `app/ui/index.html` | 278 | Khung DOM toàn bộ các sub-view. |
| | `app/ui/pixel-wave.js` | 261 | Hiệu ứng sóng chấm pixel 60fps (`10px` pitch, frame-clamped). |

## 3. Các bất biến kỹ thuật bắt buộc bảo toàn (Linux / WebKit2GTK Invariants)

Mọi thay đổi tương lai **tuyệt đối không được vi phạm** 6 quy tắc đã được kiểm chứng qua thực chiến:

1. **Chống deadlock NVIDIA DMABUF:** Luôn giữ `WEBKIT_DISABLE_DMABUF_RENDERER=1` trong `main.rs` trước khi khởi tạo GTK/WebKit (ngăn đứng hình WebProcess trên Ubuntu 24.04 + NVIDIA khi chạy `<canvas>` trên cửa sổ trong suốt).
2. **Chống nghẽn bộ gõ IBus:** Luôn giữ `GTK_IM_MODULE=gtk-im-context-simple` và xử lý tiếng Việt bằng `telex.js` (Telex + VNI) để không bao giờ bị trễ phím hoặc bật popup IBus lỗi.
3. **An toàn luồng GTK3:** Tuyệt đối **không gọi** `win.is_visible()` / API GTK từ thread nền; dùng `show_epoch: AtomicU64` để hủy các tác vụ focus/hide cũ khi đóng mở nhanh.
4. **Không chặn GTK Main Thread:** Mọi lệnh gọi mạng (`curl` dịch thuật, Notion API) hoặc xử lý nặng (Ghostscript, `pdftoppm`) bắt buộc phải là `async fn` + `tauri::async_runtime::spawn_blocking`.
5. **Tương thích Blur my Shell:** Không dùng `present_with_time(0)`, không dùng `-webkit-mask-image` kích thước lớn lặp toàn màn hình trên cửa sổ trong suốt; giữ nguyên nền `.raycast-window { background: transparent }` khi phát hiện Blur my Shell (cache 30s).
6. **Không cướp focus trong sub-editor:** Failsafe `searchInput.focus()` chỉ kích hoạt khi không ở trong `imageEditor` và `document.activeElement` không phải `<input>`/`<textarea>`.

## 4. Đánh giá nợ kỹ thuật & Kế hoạch tái cấu trúc (Refactoring Plan)

Hiện tại có **2 điểm phình (Monolith hotspots)** cần tách sớm ở `v2.6.x` trước khi thêm tính năng lớn mới:

### 4.1. Tách `app/src-tauri/src/lib.rs` (`3,447 LOC` → 6 module gọn)
- `platform_x11.rs` — X11 server time, focus grab, `is_screenshot_focus_grab`, `list_open_windows`, `activate_x11_window_by_id`, Blur my Shell detection (đặt nền móng cho trait `PlatformBackend` hỗ trợ Wayland ở `v3.0`).
- `window_lifecycle.rs` — `show_epoch`, `toggle_main_window`, `hide_main_window_clean`, single-instance lock & Unix socket listener, tray menu.
- `media_tools.rs` — Nén PDF/PNG (`gs`, `pngquant`), tạo thumbnail, chuyển đổi ảnh Base64.
- `web_tools.rs` — `translate_en_vi`, tìm kiếm Telegram `/tg`, mở URL.
- `workers.rs` — Clipboard watcher, Reminder scheduler (`critical` notify), Notion auto-sync worker.
- `lib.rs` (~300 dòng) — Khai báo `AppState`, đăng ký command và `run()`.

### 4.2. Tách `app/ui/main.js` (`2,211 LOC`) & `styles.css` (`1,705 LOC`)
- Tách `history-view.js` (phân trang 30 mục, `IntersectionObserver` lazy ảnh, preview) và `compress-view.js` khỏi `main.js`.
- Tách `styles.css` thành `tokens.css`, `layout.css`, `views.css` (dùng `@import` nội bộ, vẫn giữ 0 bước build JS/CSS).
