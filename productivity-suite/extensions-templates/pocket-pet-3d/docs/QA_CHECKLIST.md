# Quy Trình QA Đầu Ra — Pocket Pet 3D (Mochi)

Chạy đầy đủ checklist này trước mỗi lần đóng gói phát hành `pocket-pet-3d-vX.Y.Z.zip` để đảm bảo chất lượng thị giác, tương tác và an toàn dữ liệu trên máy người dùng.

---

## 1. Kiểm Tra Tự Động (Automated Gate)

Chạy từ thư mục `pocket-pet-3d/` trước khi nén zip:

```bash
# 1. Kiểm tra cú pháp Python toàn bộ backend & modules
python3 -m py_compile backend.py modules/*.py

# 2. Kiểm tra định dạng JSON (manifest & funfacts)
python3 -c "import json; json.load(open('manifest.json')); json.load(open('funfacts.json')); print('JSON OK')"

# 3. Kiểm tra đồng bộ danh sách ID vỏ giữa backend.py và ui.html
python3 - << 'EOF'
import re, backend
be_ids = [m['id'] for m in backend.ALL_SHELL_MODELS]
ui = open('ui.html', encoding='utf-8').read()
for mid in be_ids:
    assert f"'{mid}'" in ui, f"Thiếu model {mid} trong ui.html"
print("Model IDs synced:", be_ids)
EOF
```

- [ ] **Kiểm tra cú pháp JS (`node --check`)**: Trích thẻ `<script>` chính trong `ui.html` chạy `node --check` trả về exit code `0`.
- [ ] **Kiểm tra sạch bản Production (Production Zip Hygiene)**:
  - [ ] Không có mã mock preview (`window.__MOCHI_PREVIEW__`, coin demo `2000`, `LV 25` cứng) lọt vào `ui.html` bản zip.
  - [ ] `manifest.json` đã tăng `version` và tên file zip khớp đúng version (`pocket-pet-3d-vX.Y.Z.zip`).
  - [ ] Không đóng gói kèm `__pycache__/`, `.pyc`, file `.DS_Store`, `saved_games.json` hay `pet.json` cá nhân.
  - [ ] Đủ toàn bộ tệp bắt buộc: `manifest.json`, `ui.html`, `backend.py`, `icon.svg`, `funfacts.json`, `modules/*.py`, `docs/*.md`.

---

## 2. QA Thị Giác & Hình Học 3D (Visual Inspection)

Kiểm tra trực quan từng kiểu vỏ ở **4 góc nhìn**: Chính diện (`0°`), Nghiêng 3/4 trái/phải (`±35°`), Nhìn từ trên xuống, và Mặt lưng (`180°`).

### 2.1. Khung vỏ & Khớp nối
- [ ] Các lớp bo góc quanh màn hình (vỏ ngoài → viền đệm → viền chrome/bezel → LCD) **đồng tâm và đều độ dày 4 cạnh**.
- [ ] Không có khe hở nhìn xuyên nền hoặc hai khối đâm lồng vào nhau tại các đường ghép (đặc biệt kiểm tra khớp màn hình – bàn phím nghiêng của `desk_pc` và đường nối tai móc khóa của `crystal_heart`).
- [ ] Đường viền cửa sổ màn hình cong (như `crystal_heart`) bám đều theo inset path của vỏ ngoài, không có vết gãy khúc (elbow/kink) ở hai góc dưới.

### 2.2. Màn hình LCD & Mặt kính
- [ ] Mở đồng thời **Màn hình chính**, **Popup Cửa hàng**, **Popup Fun Fact**, và **Theo dõi dự án**: kiểm tra 4 góc màn hình và nhãn **`LV`** góc trên-phải **không bị cắt mất 1 pixel nào**.
- [ ] Không lộ màu vỏ bên trong khoang màn hình (vùng chuyển tiếp giữa LCD chữ nhật và viền cong phải là màu đen `#090f16` liền mạch).
- [ ] Lớp kính bảo vệ phủ kín cả LCD lẫn viền đen xung quanh, có ánh phản chiếu nhẹ tự nhiên khi xoay máy; không còn vệt kính chữ nhật cũ cắt ngang trên vỏ phi chữ nhật.

### 2.3. Nút bấm, Màu sắc, Charm & Sticker
- [ ] Hốc nút đồng tông hài hòa với màu vỏ (khi đổi sang màu tối như `midnight_shell`, màu hồng `sakura_shell`, gradient `sunset_grad` hay kim loại `gold_shell`, hốc nút đổi màu tương ứng).
- [ ] Chữ `MOCHI`, đèn LED và các nút bấm có khoảng cách thoáng, không đè chữ hay sát viền.
- [ ] Dây xích bi của `keychainPivot` đi xuyên chính giữa lỗ móc khóa, không đâm xuyên thân vỏ khi xoay mạnh.
- [ ] **Sticker (kiểm tra đủ cả 5 vỏ × 4 bộ sticker):**
  - [ ] Bám sát bề mặt, không lơ lửng khi nhìn nghiêng cạnh.
  - [ ] Không nhấp nháy, không biến mất bất thường khi xoay 360° (đặc biệt kiểm tra mặt trước + cạnh phải của `crt_tv` và `desk_pc`).
  - [ ] Kích thước rõ đẹp, không đè lên màn LCD, không đè lên nút bấm hay bảng điều khiển.

---

## 3. QA Tương Tác & Tính Năng (Functional QA)

### 3.1. Phím bấm phần cứng & Cảm ứng
- [ ] Bấm đủ **5 phím phần cứng** (`Chăm sóc`, `Pomodoro`, `Chat AI`, `Menu`, `Home`) trên từng mẫu vỏ (`classic`, `desk_pc`, `crystal_heart`, `crt_tv`) và 12 phím trên `retro_pro`: phím lún nhẹ mượt mà, nảy lại ngay khi nhả, **không bao giờ tụt sau hốc nút**.
- [ ] Thử giữ phím rồi kéo chuột ra ngoài cửa sổ (hoặc thử chạm trên màn hình cảm ứng/mobile): phím phải tự nảy lại qua `pointercancel`/`blur`, không bị kẹt ở trạng thái nhấn.

### 3.2. Cửa hàng & Lưu trữ trạng thái
- [ ] Vào **Cửa hàng → Vỏ 3D**, chuyển qua lại 3 tab con **Kiểu vỏ · Màu sắc · Sticker**: mua mới (trừ đúng Xu), trang bị ngay lập tức, khởi động lại app vẫn giữ nguyên đúng tổ hợp đã chọn.
- [ ] Mở **Mini TV**: vỏ 3D hiện tại của người dùng **được giữ nguyên**, video và nút điều khiển Mini TV trên màn hình hoạt động bình thường.

### 3.3. Mini-game & Khóa góc máy
- [ ] Mở thử ít nhất 2 mini-game (ví dụ `2048` và `Snake`): máy tự xoay về góc trực diện `0°`, **đứng im hoàn toàn** khi rê chuột qua lại (không nghiêng parallax, không nhún lên xuống).
- [ ] Khi thoát game về màn hình chính (`Home`): máy khôi phục lại hiệu ứng nghiêng theo chuột và nhịp nhún nhẹ bình thường, tiến trình game được tự động lưu vào `saved_games.json`.

---

## 4. Tiêu Chí Duyệt Phát Hành (Sign-off)

Một bản build chỉ đạt chuẩn phát hành khi:
1. Toàn bộ mục **1 (Automated Gate)** đạt 100% không có lỗi cú pháp hoặc cảnh báo thiếu tệp.
2. Không còn lỗi **P0/P1 về thị giác** (lồng khối, cắt chữ HUD/LV, mất sticker khi xoay, kẹt nút bấm).
3. Đã kiểm tra thực tế trên bản **Canvas Preview** (hoặc app Productivity Suite trên Ubuntu 24.04) với ít nhất 1 vòng phối đầy đủ `Kiểu vỏ × Màu sắc × Sticker`.
