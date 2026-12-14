# Hạ Tầng, Bảo Mật & Quy Trình Phát Hành (`v2.5.3`)

## 1. Mô hình hạ tầng: Local-First & Zero-Server

Productivity Suite được thiết kế **không cần máy chủ backend riêng (Zero-Server)**, giúp chi phí vận hành bằng **$0/tháng**, không lo lộ dữ liệu công ty ra máy chủ trung gian và hoạt động 100% khi mất mạng:

| Lớp hạ tầng | Hiện trạng (`v2.5.3`) | Ghi chú vận hành |
| :--- | :--- | :--- |
| **Runtime trên máy trạm** | Binary Rust native (`/usr/bin/productivity-suite`) + 4 CLI shim (`-toggle`, `-clipboard`, `-sticky`, `-new-note`). | Chỉ 1 tiến trình duy nhất (OS `try_lock()`), RAM khi rảnh thấp. |
| **Cầu nối trình duyệt** | Local HTTP Server `127.0.0.1:47891` + Extension MV3 `v1.7.4`. | Chỉ bind loopback `127.0.0.1`, không mở ra mạng LAN/Internet. |
| **Đồng bộ đám mây** | Kết nối trực tiếp **Client → Notion REST API** bằng Internal Integration Token của chính user. | Không đi qua proxy trung gian; dữ liệu thuộc 100% tài khoản Notion của user. |
| **Thông báo hệ thống** | `notify-send -u critical -t 0` (fallback `gdbus`) + `canberra-gtk-play`/`paplay`. | Ghi đè Do Not Disturb, ghim banner tới khi user xác nhận. |

## 2. Lưu trữ dữ liệu & Mô hình bảo mật

| Đường dẫn | Dữ liệu lưu | Bảo mật & Quyền truy cập |
| :--- | :--- | :--- |
| `~/.local/share/productivity-suite/sticky_notes.json` | Sticky Notes, cấu hình Reminder, Notion API Key & Database ID. | Quyền tệp **`0600`** (chỉ user hiện tại đọc/ghi); ghi nguyên tử qua `.json.tmp` → `rename`. |
| `~/.local/share/productivity-suite/history.json` & `images/` | Lịch sử clipboard text/HTML & ảnh PNG. | Lưu cục bộ trong `$HOME`, không đồng bộ lên cloud. |
| `~/.local/share/productivity-suite/usage.json` | Chỉ số frecency ứng dụng & lệnh. | Thuần cục bộ, phục vụ xếp hạng gợi ý. |
| `$XDG_RUNTIME_DIR/productivity-suite.{lock,sock}` | Khóa single-instance & Unix domain socket kích hoạt phím tắt. | Thư mục runtime riêng của phiên user (`0700`). |

### Ma trận phụ thuộc hệ điều hành (`DEBIAN/control`)
- **Bắt buộc (`Depends`):** `libwebkit2gtk-4.1-0`, `libgtk-3-0`, `libayatana-appindicator3-1 | libappindicator3-1`, `xclip`, `wmctrl`, `xdotool`, `libnotify-bin`, `curl`, `ghostscript`, `poppler-utils`, `zenity | kdialog`.
- **Khuyến nghị (`Recommends`):** `ffmpegthumbnailer`, `pngquant`, `libcanberra-gtk3-module`.

## 3. Quy trình Build, Đóng gói & Phân phối

### 3.1. Hiện trạng (Build cục bộ thủ công)
1. Kiểm tra cú pháp & test: `node --check app/ui/*.js` và `cargo test --offline`.
2. Build release: `cargo build --offline --release -p productivity-suite-app`.
3. Đóng gói Debian: `./build_deb.sh` → `dist/productivity-suite_<ver>_amd64.deb`.
4. Đóng gói Portable: tạo thư mục `productivity-suite-installer-v<ver>/` (gồm `.deb`, `browser-extension/`, `install.sh`, `README.md`) và nén `.tar.gz`.
5. Ký Firefox Extension: đóng gói `firefox-tabs-bridge-v<ver>.zip` (có `data_collection_permissions: { required: ["none"] }`) và ký Unlisted trên Mozilla AMO để xuất `.xpi` cài vĩnh viễn.

### 3.2. Nâng cấp hạ tầng phát hành khuyến nghị (Giai đoạn tới)

1. **Dọn dẹp Artifact & Chuẩn hóa Git:**
   - Hiện thư mục cha đang lưu hơn 60 bản `productivity-suite-installer-v*` cũ. Cần chỉ giữ lại **2 bản gần nhất** ở local và đẩy toàn bộ lịch sử phát hành lên **GitHub Releases** (gắn tag `v2.5.3`, đính kèm `.deb`, `.tar.gz`, `.xpi` và `SHA256SUMS`).
2. **Thiết lập CI/CD bằng GitHub Actions (`.github/workflows/release.yml`):**
   - **Trên mọi PR / Commit:** chạy tự động `node --check`, test bộ gõ Telex/VNI, `cargo test`, `cargo clippy`.
   - **Khi gắn tag `v*.*.*`:** runner `ubuntu-24.04` tự build `.deb`, kiểm tra `dpkg-deb -f ... Depends`, tạo gói `.tar.gz`, tạo `SHA256SUMS` và publish lên GitHub Releases tự động trong ~3 phút.
3. **Cơ chế cập nhật tự động (Auto-Update / APT Repository):**
   - **Ngắn hạn (dễ nhất):** Gắn 1 file `latest.json` trên GitHub Releases để app kiểm tra phiên bản mới 1 lần/ngày (nhẹ, không tự tải ngầm, chỉ hiện chấm thông báo nhẹ ở footer khi có bản mới).
   - **Trung hạn (cho team/công ty):** Host 1 **Static APT Repository** miễn phí trên GitHub Pages (dùng `dpkg-scanpackages` + GPG key ký gói) → các máy đồng nghiệp chỉ cần chạy `sudo apt update && sudo apt upgrade` để nhận bản mới đồng bộ toàn team!
   - **Extension tự ký tự động:** Tích hợp `web-ext sign --channel=unlisted` vào GitHub Actions (dùng AMO JWT secret) để mỗi khi nâng `browser-extension` tự động xuất file `.xpi` đã ký kèm trong Release.
