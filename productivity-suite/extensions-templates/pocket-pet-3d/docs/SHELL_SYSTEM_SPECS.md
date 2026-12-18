# Pocket Pet 3D (Mochi) — Tài Liệu Specs Hệ Thống Vỏ 3D

> **Phiên bản áp dụng:** `v2.31.10+`  
> **Nền tảng chạy:** Productivity Suite (`@ps.mode webview`, Tauri + WebKitGTK trên Ubuntu 24.04 + Python 3 stdlib backend)  
> **Engine 3D:** Three.js (r16x ESM/UMD nhúng trực tiếp trong `ui.html`)

---

## 1. Tổng Quan Kiến Trúc

Hệ thống tùy biến ngoại hình 3D của Mochi được tách độc lập thành **3 chiều (3-Dimension Shell System)** để người dùng có thể mua lẻ và phối tự do trong **Cửa hàng → Vỏ 3D**:

1. **Kiểu vỏ (`shell_models` / `equipped_model`)**: Hình khối 3D phần cứng (thân máy, viền màn hình, cụm nút bấm, tai móc khóa).
2. **Màu sắc (`shell_colors` / `equipped_color`)**: Màu sơn đơn sắc, gradient hoặc kim loại áp lên vật liệu thân vỏ của mọi kiểu máy.
3. **Sticker (`shell_stickers` / `equipped_sticker`)**: Bộ decal vinyl dán trực tiếp lên bề mặt phẳng (mặt trước, cạnh hông, nóc, mặt lưng) của kiểu vỏ đang đeo.

### Cấu trúc thư mục gói cài đặt (`pocket-pet-3d/`)

```text
pocket-pet-3d/
├── manifest.json           # Khai báo extension, version, entrypoints
├── ui.html                 # Toàn bộ 3D scene Three.js, LCD 2D Canvas, game & Shop UI
├── backend.py              # CLI JSON backend (lưu pet.json, shop, migration, game saves)
├── icon.svg                # Biểu tượng extension
├── funfacts.json           # 120 Fun Facts tiếng Việt (offline, 1 câu/ngày theo UTC+7)
├── modules/
│   ├── __init__.py
│   ├── cultivation.py      # Hệ thống Tu Tiên (mở khóa từ LV 50)
│   ├── funfact.py          # Logic chọn Fun Fact cố định theo ngày
│   ├── music.py            # Đọc metadata nhạc hệ thống (MPRIS / playerctl)
│   └── tv_proxy.py         # Local HTTP Range proxy cho Mini TV
└── docs/
    ├── SHELL_SYSTEM_SPECS.md     # Tài liệu specs kỹ thuật (file này)
    ├── MODEL_AUTHORING_GUIDE.md  # Hướng dẫn dựng & bổ sung kiểu vỏ 3D mới
    └── QA_CHECKLIST.md           # Quy trình QA đầu ra trước khi phát hành
```

---

## 2. Hợp Đồng Dữ Liệu (`backend.py` ↔ `ui.html`)

### 2.1. Trường lưu trữ trong `~/.local/share/productivity-suite/pocket-pet/pet.json`

| Trường | Kiểu | Giá trị mặc định | Mô tả |
|---|---|---|---|
| `shell_models` | `string[]` | `["classic"]` | Danh sách ID các kiểu vỏ đã sở hữu |
| `equipped_model` | `string` | `"classic"` | ID kiểu vỏ đang đeo |
| `shell_colors` | `string[]` | `["mint"]` | Danh sách ID màu sắc đã sở hữu |
| `equipped_color` | `string` | `"mint"` | ID màu sắc đang áp |
| `shell_stickers` | `string[]` | `["none"]` | Danh sách ID bộ sticker đã sở hữu |
| `equipped_sticker` | `string` | `"none"` | ID bộ sticker đang dán |

> **Tương thích ngược (Legacy Migration):** Hàm `_ensure_fields()` trong `backend.py` tự động ánh xạ các trường cũ (`shells`, `equipped_shell`) sang 3 trường mới mà không làm mất vật phẩm người chơi đã mua.

### 2.2. Các lệnh backend hỗ trợ

- `buy_model <id>` / `equip_model <id>`
- `buy_color <id>` / `equip_color <id>`
- `buy_sticker <id>` / `equip_sticker <id>`
- `buy_shell <id>` / `equip_shell <id>` *(giữ lại cho tương thích ngược)*

### 2.3. Quy tắc đồng bộ phía Frontend (`ui.html`)

- **Nguồn chân lý duy nhất cho kiểu vỏ đang hiển thị:** `getEffectiveModelKey()` luôn trả về `currentModelKey || 'classic'`. Khi mở **Mini TV**, vỏ 3D của người dùng **được giữ nguyên**, không tự động chuyển sang `crt_tv`.
- **Cache cục bộ:** `localStorage['pocket_pet_3d_shell_v2'] = { m, c, s }` dùng để khôi phục nhanh giao diện trước khi phản hồi `status` từ backend trả về.
- **Tầng phân cấp Scene Graph:**
  - `deviceGroup` (gốc xoay/nhún toàn máy)
    - `classicHardwareGroup` (`classic`)
    - `deskPcGroup` (`desk_pc`)
    - `crystalHeartGroup` (`crystal_heart`)
    - `retroTvGroup` (`crt_tv`)
    - `retroHardwareGroup` (`retro_pro`)
    - `screenAssembly` (dùng chung 1 màn LCD `lcdMesh` cho mọi vỏ)
    - `keychainPivot` (dùng chung dây xích bi & tối đa 3 charm lắc vật lý)
    - `shellStickerGroup` (**bắt buộc gắn trực tiếp vào `deviceGroup`**, không gắn vào từng vỏ con)

---

## 3. Thông Số Chuẩn Dùng Chung

### 3.1. Hệ tọa độ `screenAssembly` (LCD)

- Kích thước gốc (`scale = 1.0`): `scrW = 3.92`, `scrH = 2.64`, bán kính bo góc `scrR = 0.28`.
- Lớp `backMesh` (viền nền đen): `#090f16`, kích thước `scrW × scrH`.
- Lớp `lcdMesh` (Canvas 2D `960 × 640`): kích thước `lw = scrW - 0.06 = 3.86`, `lh = scrH - 0.06 = 2.58`, đặt tại `z = +0.012` trong `screenAssembly`.
- Lớp kính chữ nhật mặc định (`glassMesh`, `glassGlintMesh`): chỉ bật cho các vỏ có cửa sổ màn hình hình chữ nhật bo góc (`eff !== 'crystal_heart'`). Với các vỏ màn hình phi chữ nhật (như `crystal_heart`), **tắt 2 lớp này** và dựng lớp kính riêng theo đúng hình dáng cửa sổ.

### 3.2. Bảng thông số 5 kiểu vỏ hiện có (`ALL_SHELL_MODELS`)

| ID | Tên hiển thị | Giá (Xu) | Tọa độ LCD `(x, y, z)` | Tỉ lệ LCD | Điểm móc charm `(x, y, z)` | Bộ phím phần cứng (`shellMode`) |
|---|---|---|---|---|---|---|
| `classic` | Mẫu gốc | `0` | `(-0.70, 0.00, 0.728)` | `1.00` | `(2.96, 1.54, 0.08)` | `classic` (5 phím: `1, 6, 7, 11, 4`) |
| `desk_pc` | Máy Tính Bàn | `260` | `(0.00, 0.82, 0.896)` | `0.92` | `(2.18, 1.88, 0.34)` | `desk_pc` (5 phím: `1, 6, 7, 11, 4`) |
| `crystal_heart` | Trái Tim Pha Lê | `300` | `(0.00, 0.325, 0.438)` | `0.79` | `(2.16, 1.92, 0.08)` | `crystal_heart` (5 phím: `1, 6, 7, 11, 4`) |
| `crt_tv` | TV Cổ Điển | `280` | `(-0.68, 0.04, 0.885)` | `0.92` | *(ẩn charm)* | `tv` (núm xoay + phím `1, 6, 7, 11, 4` + `tv_*`) |
| `retro_pro` | Máy Retro | `320` | `(0.00, 0.96, 0.386)` | `0.82` | `(2.08, 2.48, 0.14)` | `retro` (12 phím `1..12` + núm xoay) |

### 3.3. Danh sách Màu sắc (14 màu) & Sticker (5 gói)

- **14 Màu sắc (`ALL_SHELL_COLORS`)**: `mint` (0), `sky_blue` (90), `matcha_shell` (90), `taro_shell` (100), `coral_shell` (110), `midnight_shell` (140), `sakura_shell` (150), `sunset_grad` (180), `cotton_grad` (190), `aurora_grad` (210), `cyber_shell` (220), `vapor_grad` (260), `gold_shell` (280), `holo_shell` (380).
- **5 Bộ Sticker (`ALL_SHELL_STICKERS`)**: `none` (0), `sticker_kawaii` (120), `sticker_boba` (140), `sticker_saigon` (150), `sticker_y2k` (160).

---

## 4. Hành Vi Tương Tác & Camera

- **Phím bấm phần cứng:**
  - Bộ 5 phím chuẩn: `1` (Chăm sóc), `6` (Pomodoro & Task Board), `7` (Chat AI), `11` (Menu/Game/Shop), `4` (Về Home / Thu gọn Máy hát đĩa).
  - Hành trình lún khi bấm cố định `-0.042` (`targetZ = baseZ - 0.042`), có xử lý `pointercancel` và `blur` để chống kẹt phím trên cảm ứng/WebKitGTK, kèm `touchAction = 'none'`.
- **Khóa góc trực diện khi chơi game:**
  - Khi `screen` thuộc danh sách mini-game (`guess`, `dino`, `catch`, `pop`, `snake`, `flappy`, `g2048`, `sudoku`, `tetris`, `mines`), `deviceGroup` tự khóa về góc `(0, 0)`, tắt nghiêng theo chuột (`hoverX = hoverY = 0`) và tắt nhịp nhún đứng (`position.y = 0`).
- **Tự động cân khung camera (`onResize`):**
  - Tính `zFitH` và `zFitW` riêng theo kích thước thực và trạng thái đeo charm (`hasCharms`) của từng mẫu vỏ để máy luôn lọt gọn khung hình ở mọi tỉ lệ cửa sổ.
