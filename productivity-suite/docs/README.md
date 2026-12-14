# Productivity Suite — Bộ Tài Liệu Kiến Trúc, Hạ Tầng & Chiến Lược

> **Phiên bản hiện tại:** `v2.5.3` · **Dung lượng gói `.deb`:** `4.8 MB` · **Tổng mã nguồn:** `~13.5K LOC` (Rust + Vanilla ES Modules, `0` npm bundler).

Đây là bộ tài liệu chuẩn hóa dùng chung cho **Product / Quản lý**, **Kỹ sư (Backend/Frontend)**, **QA**, và **Vận hành/Phát hành** để nắm rõ toàn bộ thiết kế hiện tại, rủi ro kỹ thuật và lộ trình dài hạn của sản phẩm.

## Bản đồ tài liệu

| Tài liệu | Nội dung chính | Đối tượng chính |
| :--- | :--- | :--- |
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Sơ đồ kiến trúc tổng thể, ranh giới crate Rust & module UI, các ràng buộc đặc thù của Linux X11/GTK3/WebKit2GTK, và kế hoạch tách nợ kỹ thuật (`lib.rs`, `main.js`). | Dev, Tech Lead, QA |
| [INFRASTRUCTURE_AND_RELEASE.md](./INFRASTRUCTURE_AND_RELEASE.md) | Mô hình hạ tầng **Local-First (Zero-Server)**, lưu trữ & bảo mật credential (`0600`), ma trận phụ thuộc OS, quy trình đóng gói `.deb` / Firefox `.xpi`, và thiết kế CI/CD + Auto-Update. | DevOps, Dev, Quản lý phát hành |
| [LONG_TERM_STRATEGY.md](./LONG_TERM_STRATEGY.md) | Chiến lược 6–18 tháng (`v2.x` → `v3.0` → `v3.5`), các nguyên tắc bảo vệ hiệu năng (**Non-Goals / Guardrails**), chỉ số KPIs/SLOs và quy chuẩn ghi nhận quyết định kiến trúc (ADR). | PM, Tech Lead, Stakeholders |

## Nguyên tắc cốt lõi của sản phẩm (Product DNA)

1. **Nhanh như native, gọn dưới 6 MB:** Không Electron, không `node_modules` runtime, không nhúng model AI nặng hàng trăm MB vào binary chính.
2. **Local-First & Zero-Server:** 100% tính năng cốt lõi chạy cục bộ, dữ liệu nằm trên máy người dùng; đồng bộ đám mây (Notion) là lớp tùy chọn chạy ngầm không bao giờ chặn UI.
3. **Ổn định đa môi trường Linux Desktop:** Tương thích chuẩn trên Ubuntu GNOME (X11 + Blur my Shell) và Linux Mint Cinnamon (X11), sẵn sàng lộ trình chuyển dịch sang Wayland ở `v3.0`.
4. **Quy trình kiểm chứng Zero-Trust:** Mọi bản phát hành đều phải vượt qua `node --check` + `cargo test --offline` + `cargo build --offline --release` + `dpkg-deb` và ghi nhật ký phiên bản tại `.agents/ledger.md`.
