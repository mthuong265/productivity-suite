# Hướng Dẫn Viết Extension cho Productivity Suite

Productivity Suite hỗ trợ hệ thống **User Extensions** siêu nhẹ (không cần cài SDK, không cần biên dịch Rust). Bạn có thể viết bằng **Bash (`.sh`), Python (`.py`), Node.js (`.js`/`.mjs`)** hoặc bất kỳ file thực thi nào — và **AI Agent (`/ai`) sẽ tự động nhận diện để gọi hộ bạn**!

---

## 1. Extension được lưu ở đâu?

Tất cả extension nằm tại thư mục:
```text
~/.config/productivity-suite/extensions/
```

**Cách mở nhanh trong app:**
1. Nhấn **`Ctrl+,`** (hoặc gõ `/cfg`) để mở **Settings**.
2. Cuộn xuống mục **User Extensions** → bấm **`Open Folder`**.
3. Thả file script mới vào đó → bấm **`Reload`** (không cần khởi động lại app).

---

## 2. Khai báo Metadata (đặt ở 30 dòng đầu của file)

Hỗ trợ cả chuẩn `@ps.*` lẫn **Raycast Script Commands (`@raycast.*`)**:

| Tag | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `@ps.title` *(hoặc `@raycast.title`)* | Có | Tên hiển thị trong Command Palette. |
| `@ps.keyword` | Không | Từ khóa tìm nhanh (VD: `uuid`, `ports`, `jira`). |
| `@ps.mode` *(hoặc `@raycast.mode`)* | Không | **Cấp 1 (Declarative):** `clipboard`, `no-view`, `detail` *(mặc định)*, `list`, `table`. **Cấp 2 (Custom UI):** `webview`. |
| `@ps.icon` | Không | Tên icon Lucide (VD: `terminal`, `key`, `network`, `globe`, `sparkles`, `clipboard-check`). |
| `@ps.description` | Không | Mô tả ngắn (AI Agent đọc dòng này để biết khi nào nên gọi extension). |
| `@ps.ai_hint` | Không | Gợi ý cú pháp `PS_QUERY` cho AI Agent (có thể khai báo nhiều dòng `# @ps.ai_hint ...`). |

### Biến môi trường & Tham số được truyền tự động
Khi extension chạy, app tự truyền sẵn:
- **`$1`** và **`$PS_QUERY`**: Chuỗi tham số người dùng nhập sau lệnh (hoặc AI truyền vào).
- **`$PS_CLIPBOARD`**: Nội dung văn bản hiện đang có trong Clipboard.

---

## 3. Cấp 1 — 5 Chế độ Declarative (`@ps.mode`) & Ví dụ mẫu

### Mẫu 1 — Copy thẳng vào Clipboard (`@ps.mode clipboard`)
Lưu thành `~/.config/productivity-suite/extensions/uuid.sh`:
```bash
#!/usr/bin/env bash
# @ps.title Generate UUID v4
# @ps.keyword uuid
# @ps.mode clipboard
# @ps.icon key
# @ps.description Generate a random UUID v4 and copy to clipboard

cat /proc/sys/kernel/random/uuid
```

### Mẫu 2 — Chạy ngầm & hiện Toast (`@ps.mode no-view`)
Lưu thành `~/.config/productivity-suite/extensions/clear-tmp.sh`:
```bash
#!/usr/bin/env bash
# @ps.title Flush DNS Cache
# @ps.keyword dns
# @ps.mode no-view
# @ps.icon terminal
# @ps.description Flush local systemd-resolved DNS cache

resolvectl flush-caches && echo "DNS cache flushed!"
```

### Mẫu 3 — Hiển thị văn bản / log chi tiết (`@ps.mode detail`)
Lưu thành `~/.config/productivity-suite/extensions/jwt-decode.py`:
```python
#!/usr/bin/env python3
# @ps.title Decode JWT from Clipboard
# @ps.keyword jwt
# @ps.mode detail
# @ps.icon key
# @ps.description Decode JWT payload currently in clipboard

import base64, json, os

token = (os.environ.get("PS_QUERY") or os.environ.get("PS_CLIPBOARD") or "").strip()
parts = token.split(".")
if len(parts) < 2:
    print("Clipboard does not contain a valid JWT.")
else:
    pad = parts[1] + "=" * (-len(parts[1]) % 4)
    data = json.loads(base64.urlsafe_b64decode(pad))
    print(json.dumps(data, indent=2, ensure_ascii=False))
```

### Mẫu 4 — Danh sách tương tác kiểu Raycast `<List>` (`@ps.mode list`)
Chỉ cần in JSON có mảng `items` ra `stdout`. Mỗi item hỗ trợ `title`, `subtitle`, `tag`, `copy` (hiện nút Copy), và `url` (hiện nút Open):

Lưu thành `~/.config/productivity-suite/extensions/docker-ps.py`:
```python
#!/usr/bin/env python3
# @ps.title Docker Containers
# @ps.keyword docker
# @ps.mode list
# @ps.icon terminal
# @ps.description List running Docker containers

import json, subprocess

items = []
out = subprocess.check_output(
    ["docker", "ps", "--format", "{{.Names}}\t{{.Image}}\t{{.Status}}\t{{.ID}}"],
    text=True
)
for line in out.splitlines():
    name, image, status, cid = line.split("\t")
    items.append({
        "title": name,
        "subtitle": f"{image} · {status}",
        "tag": cid[:8],
        "copy": cid
    })

print(json.dumps({"items": items}))
```

### Mẫu 5 — Bảng dữ liệu & Data Grid Inline-Editing (`@ps.mode table`)
In JSON ra `stdout` với `columns` và `rows` để hiển thị dạng bảng trong Extension Viewer. Nếu muốn người dùng **sửa ô trực tiếp, thêm dòng, xóa dòng** mà không cần gọi AI, chỉ cần trả thêm object `editable`.

#### Cấu trúc JSON trả về (`@ps.mode table`)
| Trường | Bắt buộc | Mô tả |
| :--- | :---: | :--- |
| `columns` | Có | Mảng tên cột (VD: `["#", "Task", "Status", "Hours"]`). |
| `rows` | Có | Mảng 2 chiều các chuỗi giá trị từng dòng. |
| `title` / `text` / `summary` | Không | Tiêu đề, thông báo trạng thái (toast), và dòng tóm tắt góc phải. |
| `tsv` | Không | Chuỗi TSV (ngăn cách `\t`); nếu có, app tự hiện nút **`Copy Excel`**. |
| `actions` | Không | Mảng nút trên thanh công cụ: `{"label": "...", "query": "...", "copy": "...", "accent": true}`. |
| `editable` | Không | Bật **inline-editing** trên bảng (xem chi tiết bên dưới). |

#### Cấu hình `editable` cho Inline-Editing
```json
"editable": {
  "fields": ["", "task", "status", "hours"],
  "context": {"month": "2026-12"},
  "update_prefix": "update ",
  "add_prefix": "add ",
  "delete_prefix": "delete ",
  "options": {
    "status": ["Todo", "Doing", "Done"]
  }
}
```
- **`fields`**: Ánh xạ từng cột sang tên key JSON. Chuỗi rỗng `""` = cột chỉ đọc (VD: cột `#`).
- **`context`**: Dữ liệu ngữ cảnh (VD: tháng, sheet ID...) tự động gộp vào mọi payload `update` / `add` / `delete`.
- **`update_prefix`**: Khi user click sửa ô (`Enter` hoặc `blur` để lưu, `Esc` để hủy, `Tab` để chuyển ô — hỗ trợ gõ tiếng Việt Telex/VNI), app gọi lại extension với `PS_QUERY = "<update_prefix>{\"row\": 1, \"<field>\": \"<giá_trị_mới>\", ...context}"` (`row` đánh số từ `1`).
- **`add_prefix`**: Tự hiện nút **`+ Add Row`** và dòng nhập nhanh ở cuối bảng. Khi submit, app gọi `PS_QUERY = "<add_prefix>{...fields, ...context}"`.
- **`delete_prefix`**: Tự hiện nút **`×`** ở cuối mỗi dòng. Khi bấm, app gọi `PS_QUERY = "<delete_prefix>{\"row\": 1, ...context}"`.
- **`options`**: Khai báo danh sách lựa chọn cho field để render `<select>` dropdown thay vì ô nhập text.

#### Ví dụ tối giản (`~/.config/productivity-suite/extensions/todo-grid.py`)
```python
#!/usr/bin/env python3
# @ps.title Quick Todo Grid
# @ps.keyword todo
# @ps.mode table
# @ps.icon clipboard-check
# @ps.description Interactive inline-editable todo table

import json, os, pathlib

DB = pathlib.Path.home() / ".local/share/productivity-suite/todo-grid.json"
DB.parent.mkdir(parents=True, exist_ok=True)
rows = json.loads(DB.read_text()) if DB.exists() else [{"task": "Sample task", "status": "Todo"}]

q = os.environ.get("PS_QUERY", "").strip()
if q.startswith("add "):
    d = json.loads(q[4:])
    rows.append({"task": d.get("task", ""), "status": d.get("status", "Todo")})
elif q.startswith("update "):
    d = json.loads(q[7:])
    idx = int(d["row"]) - 1
    if 0 <= idx < len(rows):
        for k in ("task", "status"):
            if k in d:
                rows[idx][k] = d[k]
elif q.startswith("delete "):
    d = json.loads(q[7:])
    idx = int(d["row"]) - 1
    if 0 <= idx < len(rows):
        rows.pop(idx)

DB.write_text(json.dumps(rows, ensure_ascii=False, indent=2))
print(json.dumps({
    "title": "Quick Todo Grid",
    "columns": ["#", "Task", "Status"],
    "rows": [[str(i + 1), r["task"], r["status"]] for i, r in enumerate(rows)],
    "summary": f"{len(rows)} items",
    "tsv": "\n".join(f"{i+1}\t{r['task']}\t{r['status']}" for i, r in enumerate(rows)),
    "editable": {
        "fields": ["", "task", "status"],
        "update_prefix": "update ",
        "add_prefix": "add ",
        "delete_prefix": "delete ",
        "options": {"status": ["Todo", "Doing", "Done"]},
    },
}, ensure_ascii=False))
```
> Tham khảo thêm template đầy đủ: `productivity-suite/extensions-templates/03-task-board.py`.

---

## 4. Cấp 2 — Custom Webview Mini-App (`@ps.mode webview`)

Khi cần giao diện tương tác phức tạp hơn bảng/danh sách (như **Kanban kéo-thả, Calendar, Gantt, Chart, Form đa bước, Playground...**), Productivity Suite hỗ trợ chạy Mini-App HTML/CSS/JS tự do bên trong **`<iframe sandbox="allow-scripts allow-forms">`** cô lập hoàn toàn, đi kèm **Bridge `window.ps`** và biến CSS đồng bộ theme kính mờ của app.

### 3 cách tạo Webview Mini-App
1. **Thư mục Mini-App (Khuyên dùng cho app có lưu dữ liệu + AI):**
   Tạo thư mục `~/.config/productivity-suite/extensions/my-app/` gồm:
   - `manifest.json` — khai báo metadata, `entry`, `backend`, `ai_hint`:
     ```json
     {
       "title": "Mini Kanban Board",
       "keyword": "kanban",
       "mode": "webview",
       "icon": "app-window",
       "description": "Drag-and-drop Kanban Mini-App",
       "entry": "ui.html",
       "backend": "backend.py",
       "ai_hint": [
         "list | add {\"title\":\"...\",\"col\":\"todo|doing|done\"} | move {\"id\":\"...\",\"col\":\"done\"}"
       ]
     }
     ```
   - `ui.html` — giao diện HTML/CSS/JS thuần (tự được bơm `window.ps` và biến CSS theme).
   - `backend.py` *(hoặc `backend.js` / `backend.sh`, tùy chọn)* — xử lý đọc/ghi file local khi `ui.html` gọi `ps.run(query)` **hoặc khi AI Chat (`/ai`) gọi `run_user_extension`**.
2. **1 file `.html` độc lập (không cần backend):**
   Thả thẳng file `~/.config/productivity-suite/extensions/color-tools.html` với comment ở đầu file:
   ```html
   <!-- @ps.title Color Palette Tool -->
   <!-- @ps.keyword color -->
   <!-- @ps.description Quick color converter mini-app -->
   <div style="padding:12px">...</div>
   ```
3. **1 file script duy nhất (`.py`/`.js`/`.sh`) có `# @ps.mode webview`:**
   - Khi `PS_QUERY` rỗng → in HTML ra `stdout` để render UI.
   - Khi có `PS_QUERY` (gọi từ `ps.run(...)` hoặc AI) → in JSON ra `stdout` để trả dữ liệu.

### API `window.ps` Bridge (có sẵn trong mọi Webview Mini-App)
| Hàm | Trả về | Mô tả |
| :--- | :--- | :--- |
| `await ps.run(query)` | `{ kind, text, items, table, json }` | Gọi `backend` của chính extension đó với `PS_QUERY = query` (tự `JSON.parse` vào `.json` nếu backend trả JSON). |
| `await ps.askAi(prompt, context?)` | `{ answer, model, elapsed_ms, actions }` | Gọi thẳng **AI BYOK** đang cấu hình trong Settings ngay từ bên trong Mini-App. |
| `await ps.copy(text)` | `string` | Copy văn bản vào Clipboard hệ thống. |
| `await ps.openUrl(url)` | `string` | Mở URL bằng trình duyệt mặc định. |
| `await ps.toast(message, state?)` | `true` | Hiển thị thông báo ở thanh footer (`state`: `"done"`, `"loading"`, `"error"`). |
| `await ps.setMeta(text)` | `true` | Cập nhật dòng tóm tắt nhỏ ở góc phải thanh tiêu đề Extension. |
| `await ps.pickFiles(opts?)` | `string[]` | Mở File Manager chọn file an toàn (không bị auto-hide). `opts`: `{ multiple, title, extensions }`. |
| `await ps.pickFolder(opts?)` | `string \| null` | Mở File Manager chọn thư mục an toàn. `opts`: `{ title }`. |
| `await ps.setSurface(opts)` | `true` | (PiP Floating) Đổi nền & viền cửa sổ nổi lúc chạy: `{ transparent?: boolean, border?: boolean, background?: string }`. |
| `ps.isFloating` | `boolean` | `true` nếu Mini-App đang chạy ở chế độ cửa sổ nổi PiP. |
| `await ps.close()` | `true` | Đóng Mini-App (hoặc đóng hẳn cửa sổ PiP để giải phóng RAM). |

### Biến CSS đồng bộ Theme tự động
Mọi Webview Mini-App tự động nhận các biến CSS sẵn trong `:root`:
`--ps-surface`, `--ps-surface-2`, `--ps-border`, `--ps-text`, `--ps-muted`, `--ps-dim`, `--ps-ok`, `--ps-error`.

### Custom Icon cho Extension
Bạn có thể dùng icon ảnh riêng thay cho tên icon Lucide mặc định (hiển thị trên Command Palette, Pinned Home và Settings):
- **Tự động nhận diện:** Đặt file `icon.svg`, `icon.png` hoặc `icon.webp` (tối đa 256 KB) ngay trong thư mục extension và bỏ trống `"icon"` trong `manifest.json`.
- **Chỉ định rõ trong `manifest.json`:** Dùng đường dẫn tương đối (`"icon": "assets/logo.png"`) hoặc Data URL (`"icon": "data:image/png;base64,..."`). Không hỗ trợ `../` ra ngoài thư mục extension.

### Floating PiP Window (Cửa sổ nổi không titlebar)
Mọi Webview Mini-App có thể tách thành cửa sổ nổi kiểu Picture-in-Picture (bấm nút **Float** ở góc trên phải hoặc quick-action trên Palette; hover vào cửa sổ nổi để hiện nút kéo, ghim Always-on-Top và đóng `×`).

Tùy chỉnh mặc định trong `manifest.json`:
```json
{
  "floating": {
    "enabled": true,
    "width": 420,
    "height": 520,
    "always_on_top": true,
    "transparent": false,
    "border": true,
    "background": "#121318"
  }
}
```
- Để extension **không có nền và không có viền** (ví dụ nhân vật 3D / widget trong suốt): đặt `"transparent": true, "border": false` (hoặc `"background": "transparent"`).
- Để đổi nền/viền động bằng JS khi đang nổi: gọi `await window.ps.setSurface({ transparent: true, border: false })` hoặc `await window.ps.setSurface({ transparent: false, border: true, background: "#181920" })`.
- Khi bấm đóng (`×`), cửa sổ nổi lưu vị trí/kích thước vào `~/.config/productivity-suite/floating-bounds.json` và hủy hoàn toàn WebKit process để không tốn RAM ngầm (giới hạn tối đa 3 cửa sổ PiP cùng lúc).

> Tham khảo mẫu Mini-App hoàn chỉnh (kéo-thả + lưu JSON + nút AI Focus): `productivity-suite/extensions-templates/04-kanban-board/`.

---

## 5. Cách chạy & Pin Extension ra Trang Chính
1. **Gõ trực tiếp tên / keyword** trong Command Palette (`Alt+Space`).
2. **Gõ `/ext`** để liệt kê toàn bộ extension đã cài (cả Cấp 1 lẫn Cấp 2).
3. **Pin ra Trang Chính (Home):**
   - Bấm nút **Pin** trong **Settings → Extensions**, nút **Pin** trên thanh tiêu đề Extension, hoặc icon **Pin** (quick action) trên dòng extension ở Command Palette.
   - Các extension đã pin sẽ xuất hiện ngay ở nhóm **Pinned Extensions** mỗi khi mở launcher (`Alt+Space`).
4. **Nhờ AI chạy hộ (`/ai`):** Ví dụ gõ `/ai giải mã JWT trong clipboard giúp tôi` hoặc `/ai thêm thẻ "Review PR" vào cột todo trên Kanban board` → AI tự nhìn thấy extension và gọi backend trực tiếp!
