# Hướng Dẫn Dựng & Bổ Sung Model Vỏ 3D Mới Cho Mochi

Tài liệu này tổng hợp quy trình kỹ thuật chuẩn và các nguyên tắc dựng hình 3D (Three.js) đã được kiểm chứng thực tế để thêm một kiểu vỏ mới vào **Pocket Pet 3D — Mochi** mà không gặp lỗi lồng khối, lệch bo góc, che màn hình hay nháy sticker.

---

## 1. Phân Tích Thiết Kế Trước Khi Code

Trước khi viết dòng code Three.js nào, cần chốt rõ 6 thông số hình học trên bản vẽ/ảnh mẫu:

1. **Khối lượng & tỉ lệ tổng thể:** Xác định chiều rộng `W`, chiều cao `H`, chiều sâu `D` trong hệ tọa độ thế giới (tham chiếu: `scrW = 3.92, scrH = 2.64`).
2. **Tỉ lệ & vị trí màn LCD:** Chọn `MODEL_SCR_SCALE` sao cho thanh HUD trên cùng (đặc biệt là nhãn `LV25` góc trên-phải) và 4 góc popup Cửa hàng không bao giờ bị viền vỏ che khuất.
3. **Vùng nút bấm:** Đảm bảo có đủ khoảng trống cho cụm 5 phím chuẩn (`1, 6, 7, 11, 4`) kèm độ sâu hốc nút và khoảng hở tối thiểu `≥ 0.08` với chữ `MOCHI` hoặc mép màn hình.
4. **Cơ chế phối màu:** Xác định rõ vật liệu nào đổi màu theo **Màu sắc** (`bodyMatRef`), vật liệu nào giữ trung tính/đổi theo `face` (`creamMatRef`), vật liệu nào tự tính tông đậm hơn (`socketMatRef`).
5. **Điểm treo charm:** Quyết định vỏ có đeo móc khóa hay không; nếu có, thiết kế tai móc liền khối trực tiếp vào đường bao vỏ thay vì ghép vòng rời.
6. **5 mặt phẳng dán sticker:** Chỉ định trước 5 vị trí **phẳng, không nằm trên bevel cong**, không che LCD/nút bấm/bảng điều khiển.

---

## 2. Quy Trình 10 Bước Tích Hợp Model Mới

Giả sử bạn thêm mẫu vỏ mới có ID là `my_shell`:

### Bước 1 — Khai báo danh mục ở `backend.py`
Thêm 1 object vào `ALL_SHELL_MODELS`:
```python
{"id": "my_shell", "name": "Tên Hiển Thị", "price": 300, "min_lv": 1, "col": "#93c5fd"},
```

### Bước 2 — Khai báo danh mục ở `ui.html`
Thêm dòng tương ứng vào hằng số `ALL_SHELL_MODELS` (khớp tuyệt đối `id`, `name`, `price`, `min_lv`, `col` với `backend.py`).

### Bước 3 — Vẽ icon thumbnail pixel-art trong Cửa hàng
Trong hàm vẽ thumbnail Shop (`else if (kind === 'model')`), thêm nhánh `if (id === 'my_shell') { ... }` vẽ silhouette đặc trưng của mẫu máy bằng hàm `px(x, y, w, h, color)`.

### Bước 4 — Khai báo biến tham chiếu vật liệu
Bổ sung biến ref (ví dụ `myShellBodyMatRef`, `myShellSocketMatRef`) cạnh nhóm `let retroBodyMatRef = null, ...` để hàm `applyShellAppearance()` cập nhật màu/gradient động.

### Bước 5 — Dựng Group 3D (`myShellGroup`)
- Tạo `const myShellGroup = new THREE.Group(); myShellGroup.visible = false; deviceGroup.add(myShellGroup);`
- Gán `applyBoxUVs(geo)` cho mọi `ExtrudeGeometry` thân vỏ để texture gradient (`sunset_grad`, `aurora_grad`, `vapor_grad`...) trải đều không bị kéo giãn.
- Mọi nút bấm tương tác bắt buộc gắn:
  - `bMesh.userData = { btnDef: def, btnGroup: bGroup, baseZ, shellMode: 'my_shell' };`
  - `iMesh.userData = bMesh.userData;`
  - `bGroup.userData = { baseZ, targetZ: baseZ, targetScale: 1, def, mat: bMat };`
  - Đẩy vào `buttonMeshes.push(bMesh, iMesh)` và `btnGroups.push(bGroup)`.

### Bước 6 — Đăng ký chuyển đổi vỏ trong `syncDeviceModelForScreen()`
- Thêm `(myShellGroup.visible !== (eff === 'my_shell'))` vào biến `changed`.
- Đặt `myShellGroup.visible = (eff === 'my_shell');`.
- Trong chuỗi `if/else if (eff === 'my_shell')`: set `keychainPivot.visible`, `screenAssembly.position`, `screenAssembly.scale`, `keychainPivot.position`.
- Nếu cửa sổ màn hình **không phải hình chữ nhật**, nhớ ẩn `glassMesh.visible` & `glassGlintMesh.visible` tương tự `crystal_heart` và tự dựng lớp kính riêng.

### Bước 7 — Cập nhật bộ lọc Raycast nút bấm (2 vị trí!)
Trong cả `pointerdown` và `pointermove`, thêm nhánh `(_effM === 'my_shell' ? 'my_shell' : ...)` vào biến `_btnMode` để chỉ nhận click/hover cho đúng bộ nút của vỏ đang hiện.

### Bước 8 — Định nghĩa 5 tọa độ sticker trong `SPOTS_BY_MODEL`
Thêm key `my_shell: [ ... ]` trong `rebuildShellStickers()` với đủ mặt trước, cạnh hông/nóc và mặt lưng.

### Bước 9 — Đồng bộ phối màu trong `applyShellAppearance()`
Gọi `_applyColorToMat(myShellBodyMatRef, ...)` và cập nhật `myShellSocketMatRef.color.setHex(hex).multiplyScalar(0.76)` để hốc nút luôn hài hòa với màu vỏ.

### Bước 10 — Cân khung camera trong `onResize()` & tăng version
- Thêm `isMyShell = (effM === 'my_shell')` vào `zFitH`, `zFitW` và `camera.position`.
- Tăng trường `"version"` trong `manifest.json` (theo chuẩn SemVer `vX.Y.Z`).

---

## 3. Quy Tắc Vàng Khi Dựng Hình 3D (Bài Học Thực Chiến)

### 3.1. Bo góc đồng tâm khi dùng `ExtrudeGeometry`
Trong Three.js, `bevelSize = b` sẽ **phồng cạnh ngoài ra thêm `b`** và **thu hẹp lỗ khoét vào trong thêm `b`**:
- Kích thước ngoài thực tế: `W_eff = w + 2*b`, `H_eff = h + 2*b`, `R_eff = r + b`.
- Kích thước lỗ khoét thực tế: `W_hole = w_h - 2*b`, `R_hole = r_h - b`.
- **Nguyên tắc đồng tâm:** Để các lớp vỏ → viền kem → viền chrome → màn LCD có độ dày đều nhau 4 cạnh và bo góc khớp nhau hoàn hảo, phải giữ `pad_X === pad_Y === pad` và tính `R_outer = R_inner + pad` **sau khi cộng `bevelSize`**.

### 3.2. Tránh lồng khối tại khớp nối giữa hai bộ phận (như `desk_pc`)
- Luôn tính tọa độ biên thực tế **đã bao gồm `bevelSize` và `bevelThickness`** trước khi ghép 2 khối (ví dụ: đáy màn hình ở `y = -0.754`, thì mặt trên của khối bàn phím nghiêng có `bevelSize = 0.08` phải khai báo đường 2D ở `y = -0.835` để mặt thực chạm vừa khít `-0.755`).
- Với mặt nghiêng (như bàn phím `desk_pc`), đặt nhóm nút con tại đúng trung điểm mặt nghiêng **đã dịch theo pháp tuyến ngoài `+ bevelSize * (nY, nZ)`**, xoay `rotation.x = -Math.atan2(dz, -dy)`.

### 3.3. Dựng viền cửa sổ màn hình theo Inset Path (như `crystal_heart`)
- **Không vẽ tay lại đường cong riêng** cho cửa sổ màn hình bên trong vỏ cong — rất dễ lệch độ dày viền.
- Lấy mẫu ~180 điểm dọc đường bao ngoài CCW (`getSpacedPoints(180)`), dịch vào trong theo pháp tuyến đơn vị `(-ty, tx) / |t|` một khoảng cố định `insetDist`.
- Nếu cắt ngang đáy cửa sổ, kéo tiếp tuyến tại điểm cuối đường cong xuống giao với đường ngang `y = bottomY` để bo góc **liên tục tiếp tuyến G1** (`quadraticCurveTo(cornerX, bottomY, cornerX ± filletW, bottomY)`), loại bỏ hoàn toàn vết gãy khúc ở hông.

### 3.4. Xử lý màn hình phi chữ nhật & kính bảo vệ
- Lót 1 tấm nền đen **cùng mã màu `#090f16`** với `backMesh` kín toàn bộ hình dáng cửa sổ ngay phía sau `screenAssembly` để che sạch phần giao nhau giữa LCD chữ nhật và viền cong.
- Tắt `glassMesh` & `glassGlintMesh` hình chữ nhật mặc định; dựng **2 lớp kính cong theo đúng biên dạng cửa sổ** phủ lên cả LCD lẫn vùng viền đen:
  1. Lớp vật lý 3D cong nhẹ (`MeshPhysicalMaterial`, `clearcoat: 1.0`, `roughness: 0.06`, `opacity: 0.22`) để bắt phản chiếu môi trường khi xoay máy.
  2. Lớp bóng phản chiếu studio (`AdditiveBlending`, `depthWrite: false`) tạo cảm giác mặt kính nguyên khối.

### 3.5. Đúc tai móc khóa liền khối (không chồng torus rời)
- Với vỏ trong suốt (`transparent: true`), tuyệt đối không đặt thêm một mesh vòng tròn rời đè lên thân vỏ vì nét giao cắt bên trong sẽ lộ rất rõ.
- Ghép trực tiếp cung tai móc vào mảng điểm đường bao ngoài (`Shape`) thành **1 đường kín duy nhất**, sau đó đục lỗ tròn móc khóa bằng `Shape.holes.push(earHolePath)`.

### 3.6. Sticker bám chặt bề mặt, không nháy theo góc quay
- Luôn dùng vật liệu decal **alpha-cutout đục** (`transparent: false`, `alphaTest: 0.18`, `depthTest: true`, `depthWrite: true`, `polygonOffset: true`, `polygonOffsetFactor: -10`, `polygonOffsetUnits: -10`) để ghi thẳng vào Z-buffer, tránh lỗi tranh thứ tự vẽ với vỏ trong suốt.
- Đặt tọa độ sticker cách mặt phẳng thực đúng **`+0.003` đến `+0.008`**, nằm gọn trong vùng phẳng (tránh đè lên bevel cong, khung viền chrome hay bảng điều khiển như `panelFrame` của TV).
- Xoay sticker theo thứ tự cục bộ: `m.rotation.set(0,0,0)` → `rotateX` / `rotateY` (áp vào mặt hông/nóc/lưng) → sau cùng mới `rotateZ(sp.rot)` để sticker xoay phẳng trên bề mặt, không bị nghiêng cắm vào thân vỏ.

### 3.7. Hốc nút & hành trình nhấn phím
- Không dùng chung `socketMat` màu kem của vỏ gốc cho các vỏ màu khác; tạo `socketMat` riêng ăn theo `baseColor.multiplyScalar(0.76)`.
- Đảm bảo `baseZ - 0.042 + (depth + bevelThickness)` luôn lớn hơn mặt trước của `sock` ít nhất `+0.03` để mặt phím không bao giờ tụt sau hốc nút khi bấm.
