# Hướng dẫn làm việc trên repo

Repo: https://github.com/Siuculala/AMD

## 1. Nhận lời mời

Mình đã mời mọi người qua email. Kiểm tra hộp thư, tìm mail từ GitHub, bấm **Accept invitation**.

Chưa có tài khoản GitHub thì làm theo hướng dẫn trong mail để tạo.

## 2. Cài đặt

Visual Studio 2026 với hai workload:
- *ASP.NET and web development*
- *Data storage and processing* (bắt buộc — cung cấp SQL Server LocalDB)

Thiếu thì mở **Visual Studio Installer → Modify** để tích thêm.

## 3. Clone repo

Visual Studio → màn hình khởi động → **Clone a repository**

Repository location: `https://github.com/Siuculala/AMD.git`

**Đừng dùng Download ZIP** — tải ZIP thì không push lên được.

## 4. Dựng database

Mở `cw.slnx`, rồi **Tools → NuGet Package Manager → Package Manager Console**, gõ:

```
Update-Database
```

## 5. Chạy thử

Nhấn **F5**. Xem dòng `Now listening on:` trong cửa sổ console để biết cổng, rồi mở trình duyệt vào `https://localhost:XXXX/files`.

Ra 3 bản ghi JSON là xong.

## 6. Tạo branch riêng

Góc dưới phải Visual Studio có tên branch (`master`) → bấm vào → **New Branch**

Đặt tên theo phần việc: `feature/api-upload`, `feature/frontend`, `feature/testing-cloud`

**Không làm trực tiếp trên `master`.**

## 7. Commit và push

- **Git → Commit or Stash** → viết message → **Commit All**
- **Git → Push**

## 8. Gộp vào master

Mở repo trên GitHub → thanh vàng **Compare & pull request** → **Create pull request** → **Merge**

## 9. Mỗi ngày trước khi làm

**Git → Fetch** → chuyển sang `master` → **Pull** → về branch mình → **Merge** `master` vào.

Nếu có migration mới thì chạy lại `Update-Database`.

---

## Quy tắc

1. **Không sửa `Models/`, `Data/`, `Migrations/`** — cần đổi cấu trúc database thì báo Hùng. Hai người cùng tạo migration là hỏng.
2. **Không push thẳng lên `master`** — luôn qua branch và Pull Request.
3. **Pull trước khi push.** Push báo `rejected` nghĩa là có người push trước, pull về rồi push lại.

## Test API

File **`cw.http`** có sẵn 7 request. Mở trong Visual Studio, bấm **Send request** phía trên mỗi khối.

| Request | Đúng |
|---|---|
| `GET /files` | 200, 3 bản ghi |
| `GET /files/demo01` | 200 |
| `GET /files/demo02` | 404 (hết hạn) |
| `GET /files/demo03` | 404 (hết lượt tải) |
| `POST /files` mã mới | 201 |
| `POST /files` mã `demo01` | 409 |
| `DELETE /files/test99` | 204 |

Sửa code xong chạy lại 7 request này để chắc không làm hỏng gì.

## Dữ liệu mẫu

| Mã | Trạng thái |
|---|---|
| `demo01` | Còn hạn |
| `demo02` | Đã hết hạn |
| `demo03` | Hết lượt tải 5/5 |

Chỉ có metadata trong database, file vật lý chưa tồn tại.

## Lỗi thường gặp

| Lỗi | Cách sửa |
|---|---|
| `Update-Database` không kết nối được | Thiếu workload *Data storage and processing* |
| Mở `localhost:7162` không được | Mỗi máy một cổng, xem dòng `Now listening on:` |
| Push báo `rejected` | Pull về trước rồi push lại |
| Build lỗi sau khi pull | Chuột phải Solution → **Restore NuGet Packages** |