# PlayerAuctions Extension V1

Extension tự động điền form và tạo offer bán tài khoản **Pokémon Go** trên sàn [PlayerAuctions.com](https://www.playerauctions.com), được xây dựng tương tự cơ chế của **EldoradoExtensionV4**.

---

## 🚀 Các Tính Năng & Cấu Hình Cập Nhật

1. **Điều Hướng Tự Động (Navigation Flow):**
   - Tự động bấm nút `Create Offer` tại trang danh sách Active Offers (`app-active-offers`).
   - Tự động tìm kiếm và chọn game **Pokémon Go** từ dropdown typeahead.
   - Tự động click chọn danh mục sản phẩm **Accounts**.
   - Tự động chờ form chi tiết (`app-account`) hiển thị hoàn tất.

2. **Thông Tin Điền Form (Đúng theo cấu hình yêu cầu):**
   - **Character name:** `Something`
   - **First name:** `Tra`
   - **Last name:** `Tran`
   - **Phone with area code:** `0358755918`
   - **Email:** `trapkm10@gmail.com`
   - **City:** `Hồ Chí Minh`
   - **Country:** `Vietnam`
   - **Checkbox "Same as original":** Tự động tích chọn và dự phòng điền bộ thông tin thứ hai.
   - **Security Question Choice:** Tự động chọn **Yes**.
   - **Extra instruction:** Để trống theo yêu cầu.
   - **Cover Image:** Để trống, hoàn toàn không xử lý upload ảnh bìa theo yêu cầu.
   - **Server:** Tự động chọn **Main Server** qua dropdown `nz-select`.
   - **Title & Price linh hoạt:**
     - **Title mặc định tự ghép**: Nhập dạng `4428|david34815p|18.9` -> Title tự động ghép `#4428 <Title từ extension.txt>`.
     - **Title chỉnh sửa thủ công**: Nhập dạng `#4428 Level 70, 380 Pokemon...|david34815p|18.9` -> Extension giữ nguyên 100% Title bạn đã chỉnh sửa thủ công.
     - **Price**: Ưu tiên lấy giá tùy chỉnh ở phần thứ 3 (ví dụ `18.9`), nếu không có sẽ tự tính theo công thức chuẩn.
   - **After-Sale Protection:** Mặc định chọn **None**.
   - **Delivery Mode:** Tự động đảm bảo chọn tab **Automatic Delivery** (`Standard ID`, Username, Password mặc định `Teamtoi273@`).
   - **Duration & Agreement:** Thời hạn `30 Days` và tự động tích đồng ý điều khoản `Secure Seller Delivery Agreement`.

3. **Description & Chèn Hình Ảnh Tự Động Vào Trình Soạn Thảo (TinyMCE):**
   - Nội dung mô tả áp dụng chính xác theo mẫu:
     ```
     Visit my PlayerAurtion's store to view all my Summoners War Accounts (Cheap, Rare and many types):

     playerauctions.com/store/tradaik5/

     ✅ Welcome to my account ✅

     [Các hình ảnh part_0.jpg đến part_5.jpg sẽ được tự động chèn vào đây]
 
     *How to BUY:
     1. Click “Buy Now”...
     ...
     ❤ LOVE DEAL FOR U❤️
     ```
   - **Xử lý hình ảnh thông minh (`part_0.jpg` đến `part_5.jpg`):**
     - Quét tuần tự từ `part_0.jpg` đến `part_5.jpg` từ `http://localhost:8080/<username>/part_X.jpg`.
     - **Cơ chế Upload Gallery CDN tuần tự (Mặc định - Chuẩn PlayerAuctions):** Tự động mở popup `Insert Image`, tải lên tuần tự từng ảnh một (`part_0.jpg`, `part_1.jpg`, ...) để đảm bảo Angular component nhận diện 100%, ghi nhận link Azure CDN rồi đóng popup `Insert Image` (Ng-Zorro Ant Modal) an toàn.
     - **Cơ chế Base64 (Dự phòng / Tùy chọn):** Có thể bật trong "⚙ Cấu hình nâng cao", tự động nén canvas và nhúng trực tiếp Data URL Base64 vào Description mà không cần mở gallery.

---

## 🛠 Hướng Dẫn Cài Đặt

1. Mở trình duyệt Chrome / Brave / Edge.
2. Truy cập vào đường dẫn: `chrome://extensions/`
3. Bật công tắc **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
4. Nhấn nút **Load unpacked** (Tải tiện ích đã giải nén).
5. Chọn thư mục:
   ```
   /Users/tranthanhtra/Dev/pkmmono/PlayerAuctionExtensionV1
   ```

---

## 💻 Cách Sử Dụng

1. **Khởi chạy Local Image & Data Server:**
   - Đảm bảo server chứa dữ liệu `extension.txt` và hình ảnh tài khoản đang chạy tại cổng `8080` (`http://localhost:8080/`).
2. **Mở trang PlayerAuctions:**
   - Đăng nhập tài khoản bán hàng trên `https://www.playerauctions.com`.
   - Mở trang **For Sale Offers** (`https://www.playerauctions.com/offers`) hoặc trang tạo offer.
3. **Mở Popup Extension:**
   - Bấm vào icon của **PlayerAuctions Extension V1** trên thanh công cụ trình duyệt.
   - Dán danh sách tài khoản theo định dạng:
     ```
     4170|alex29042p
     3019|user2
     ```
4. **Chạy tự động:**
   - Nhấn nút **Điền Form Tự Động**.
   - Extension sẽ tự động điền đầy đủ các thông tin, nhúng hình ảnh vào Description và tạo offer lần lượt cho toàn bộ danh sách.
