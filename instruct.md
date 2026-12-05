# Hướng dẫn làm việc chung trên repo

Repo: https://github.com/Siuculala/AMD

---

## Bước 1 — Cài đặt cần có

Kiểm tra máy đã có đủ:

- **Visual Studio 2026** với hai workload:
  - *ASP.NET and web development*
  - *Data storage and processing* ← bắt buộc, nó cung cấp SQL Server LocalDB
- **.NET 10 SDK**
- **Git** (Visual Studio đã cài sẵn, không cần cài thêm)

Thiếu workload nào thì mở **Visual Studio Installer** → **Modify** → tích thêm → Install.

---

## Bước 2 — Gửi username GitHub cho Hùng

Repo để Public nên ai cũng tải về được, nhưng **chỉ người được thêm vào mới push lên được**.

Vào github.com, nhìn góc trên phải, lấy username của mình (ví dụ `Siuculala`) rồi gửi vào nhóm.

Sau khi được thêm, kiểm tra email GitHub và bấm **Accept invitation**.

---

## Bước 3 — Clone repo về máy

**Không dùng nút Download ZIP.** Tải ZIP thì không push lên được.

Cách 1 — trong Visual Studio:
1. Mở Visual Studio, màn hình khởi động chọn **Clone a repository**
2. Repository location: `https://github.com/Siuculala/AMD.git`
3. Path: chọn thư mục muốn lưu, ví dụ `D:\code\AMD`
4. Bấm **Clone**

Cách 2 — bằng lệnh:
```bash
git clone https://github.com/Siuculala/AMD.git
```

---

## Bước 4 — Mở solution

Mở file **`cw.slnx`** bằng Visual Studio.

---

## Bước 5 — Tạo database trên máy mình

Database không nằm trong repo, mỗi người phải tự dựng từ migration.

1. **Tools → NuGet Package Manager → Package Manager Console**
2. Đợi hiện dấu nhắc `PM>`
3. Gõ:

```
Update-Database
```

Chờ chạy xong, thấy `Done.` là được.

---

## Bước 6 — Chạy thử

1. Nhấn **F5**
2. Nhìn cửa sổ console đen, tìm dòng `Now listening on: https://localhost:XXXX`
3. Mở trình duyệt vào `https://localhost:XXXX/files`

Phải trả về 3 bản ghi JSON. Nếu ra `[]` thì chưa chạy `Update-Database`.

---

## Bước 7 — Tạo branch riêng của mình

**Không làm trực tiếp trên `master`.**

1. Góc dưới bên phải Visual Studio có tên branch hiện tại (`master`), bấm vào
2. Chọn **New Branch**
3. Đặt tên theo phần việc của mình:
   - `feature/api-upload`
   - `feature/frontend`
   - `feature/testing-cloud`
4. Tích **Checkout branch** rồi bấm **Create**

Từ giờ mọi thay đổi của bạn nằm trên branch này, không ảnh hưởng ai.

---

## Bước 8 — Code và commit

Làm việc bình thường. Khi xong một phần:

1. **Git → Commit or Stash**
2. Gõ message mô tả ngắn gọn bạn vừa làm gì, ví dụ:
   - `Add file upload endpoint with 10MB limit`
   - `Add drag and drop upload page`
3. Bấm **Commit All**

Commit thường xuyên, mỗi khi xong một việc nhỏ. Đừng dồn cả ngày vào một commit.

---

## Bước 9 — Push branch lên GitHub

**Git → Push**

Lần đầu nó hỏi tạo branch trên GitHub, bấm **OK**.

---

## Bước 10 — Tạo Pull Request để gộp vào master

1. Mở https://github.com/Siuculala/AMD
2. Sẽ thấy thanh vàng **Compare & pull request** → bấm vào
3. Viết vài dòng mô tả bạn đã làm gì
4. Bấm **Create pull request**
5. Bấm **Merge pull request** → **Confirm merge**

---

## Bước 11 — Mỗi ngày trước khi làm: lấy code mới nhất

Người khác cũng đang push code lên. Trước khi bắt đầu làm:

1. **Git → Fetch**
2. Chuyển sang branch `master` → **Git → Pull**
3. Chuyển về branch của mình
4. **Git → Merge** → chọn `master` → merge vào branch hiện tại

Nếu ai đó vừa thêm migration mới, chạy lại:

```
Update-Database
```

Làm bước này mỗi ngày thì gần như không bao giờ bị conflict lớn.

---

## Quy tắc bắt buộc

**1. Không sửa `Models/`, `Data/`, `Migrations/`**

Ba thư mục này thuộc phần database. Cần thêm cột hay đổi cấu trúc thì **báo Hùng**, đừng tự sửa.

Lý do: hai người cùng tạo migration sẽ sinh ra hai file đụng nhau, và sửa rất mất thời gian.

**2. Không push thẳng lên `master`**

Luôn làm trên branch riêng rồi tạo Pull Request.

**3. Không commit file rác**

`bin/`, `obj/`, `.vs/` đã bị `.gitignore` loại. Nếu thấy chúng xuất hiện trong danh sách Changes thì báo lại, đừng commit.

**4. Pull trước khi push**

Nếu push báo lỗi `rejected`, nghĩa là có người đã push trước bạn. Pull về trước rồi push lại.

---

## Test API nhanh

File **`cw.http`** trong repo có sẵn 7 request thử đủ mọi trường hợp.

Mở file đó trong Visual Studio, bấm chữ **Send request** màu xám phía trên mỗi khối.

| Request | Kết quả đúng |
|---|---|
| `GET /files` | 200, 3 bản ghi |
| `GET /files/demo01` | 200 |
| `GET /files/demo02` | 404 (đã hết hạn) |
| `GET /files/demo03` | 404 (hết lượt tải) |
| `POST /files` mã mới | 201 |
| `POST /files` mã `demo01` | 409 |
| `DELETE /files/test99` | 204 |

Sau khi bạn sửa code, chạy lại 7 request này để chắc chắn không làm hỏng gì.

---

## Dữ liệu mẫu có sẵn

| Mã | Trạng thái |
|---|---|
| `demo01` | Ảnh PNG, còn hạn, không giới hạn lượt tải |
| `demo02` | PDF, **đã hết hạn** |
| `demo03` | ZIP, **hết lượt tải 5/5** |

Ba file vật lý chưa tồn tại trên ổ đĩa, chỉ có metadata trong database. Phần lưu file thật thuộc người làm API upload.

---

## Gặp lỗi thường gặp

**`Update-Database` báo không kết nối được server**
→ Thiếu workload *Data storage and processing*. Mở Visual Studio Installer → Modify → tích thêm.

**Cổng `7162` không mở được**
→ Mỗi máy một cổng khác nhau. Xem dòng `Now listening on:` trong cửa sổ console.

**Push báo `rejected`**
→ Có người push trước bạn. Git → Pull, rồi Push lại.

**Build lỗi sau khi pull**
→ Có thể có package mới. Chuột phải Solution → **Restore NuGet Packages**, rồi build lại.