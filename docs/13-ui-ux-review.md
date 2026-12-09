# Đánh giá tổng thể UI/UX & Đề xuất tinh gọn giao diện (FaxTech)

> **Ngày đánh giá:** 2026-12-09  
> **Phạm vi kiểm thử:** Trải nghiệm thực tế toàn bộ luồng trên trình duyệt (`1440×900` Desktop & `390×844` Mobile) kết hợp rà soát mã nguồn `apps/web/src` qua cả 4 vai trò: **Khách vãng lai / Khách hàng (`CUSTOMER`)**, **Designer (`DESIGNER`)**, **Quản lí (`ADMIN`)**, **Xưởng sản xuất (`PRODUCTION`)**.

---

## 1. Những điểm trải nghiệm đã làm tốt

1. **Giữ bản nháp mượt mà cho khách chưa đăng nhập (`/studio`):** Khách cấu hình áo xong mới bấm `"Đăng nhập để tạo mẫu"` được mở modal ngay tại chỗ, không mất dữ liệu đã chọn (mẫu áo, tên/số lưng, ghi chú).
2. **Nhập danh sách đội từ Excel thông minh (`OrderListStep`):** Tự tách cột tên/số/size, tự cảnh báo trùng số áo, bật tuỳ chọn `1 dòng / 2 dòng` cho tên dài và hỏi xác nhận rõ từng dòng còn trống (`Dòng 4, 5`) thay vì chặn cứng.
3. **Kiểm soát phiên bản AI & duyệt độc lập 3 góc nhìn (`/design/[id]`):** Cho phép đối chiếu các phiên bản chỉnh sửa trước đó, khóa mặt trước rồi tạo/duyệt riêng từng góc (`Mặt trước`, `Mặt sau`, `Cận logo / Cận hình in`) hoặc tạo lại từng góc kèm ghi chú.
4. **Chốt chặn thao tác nhầm cho Xưởng in (`/workshop/[id]`):** Mỗi bước chuyển công đoạn (`Tiếp nhận`, `Bắt đầu sản xuất`, `Hoàn tất`, `Gửi hàng`) đều yêu cầu nhập ghi chú bắt buộc và tích ô cam kết.

---

## 2. Top 5 điểm nghẽn UI/UX nghiêm trọng nhất (P0 – P1)

### [P0] Ngõ cụt ở bước cuối (`Đặt cọc`) khi cổng thanh toán chưa sẵn sàng
- **Vị trí:** `apps/web/src/components/deposit-panel.tsx` (dòng 91–110), `apps/web/src/components/order-panel.tsx` (dòng 237–279).
- **Vấn đề:** Sau khi khách hoàn tất toàn bộ quá trình thiết kế, nhập danh sách size và bấm **"Chốt sản phẩm"** (khóa cứng thiết kế không sửa được nữa), sang `/design/[id]/dat-coc` nếu SePay/MoMo chưa cấu hình hoặc bảo trì thì nút thanh toán bị `disabled` cùng câu *"Vui lòng liên hệ cửa hàng để được hỗ trợ"*. Trên trang không có số điện thoại/Zalo cửa hàng, không có link sang `/support`, và không cho khách gửi thông tin người nhận đã điền để tạo yêu cầu gọi lại.
- **Hướng xử lí:** Cho phép nút dự phòng `"Gửi đơn để cửa hàng liên hệ thu cọc"` (hoặc hiển thị rõ số hotline/Zalo + nút mở nhanh phiếu hỗ trợ kèm mã thiết kế đã chốt).

### [P1] Bước 2 (`Số lượng và size`) hiển thị sai thông điệp giá tạm tính
- **Vị trí:** `apps/web/src/components/studio/order-list-step.tsx` (dòng 105–114, 311–323) & `apps/web/src/components/order-panel.tsx` (dòng 81–83).
- **Vấn đề:** Component `PriceLine` mặc định hiển thị `"Cửa hàng sẽ báo giá khi gọi cho bạn"` mỗi khi `quote === null`. Do đó khi khách chưa nhập số lượng (`0` áo), chưa chọn xong size cho toàn bộ các dòng cầu thủ, hoặc đang trong `600ms` chờ API tính giá, màn hình luôn báo *"Cửa hàng sẽ báo giá khi gọi cho bạn"* (mâu thuẫn với Bước 1 hứa tính giá ở Bước 2, rồi sang Bước 3 giá lại bất ngờ hiện ra). Ngoài ra nút `"Tiếp tục: Duyệt và chốt"` vẫn sáng khi tổng số áo bằng `0`.
- **Hướng xử lí:** Tách rõ thông điệp theo trạng thái:
  - Chưa nhập số lượng: *"Nhập số lượng từng size để xem giá tạm tính"*.
  - Đang điền dở bảng đội: *"Chọn đủ size các dòng để tính tổng tiền"*.
  - Đang gọi API báo giá: *"Đang tính giá…"*.
  - Khóa (`disabled`) nút `"Tiếp tục: Duyệt và chốt"` khi `members.length === 0`.

### [P1] Khóa cứng 48 giờ khi gửi yêu cầu Designer — không thể rút lại nếu bấm nhầm
- **Vị trí:** `apps/web/src/components/task-waiting.tsx` (dòng 35–90).
- **Vấn đề:** Ngay khi khách bấm `"Gửi cho designer"`, toàn bộ chức năng sửa bằng AI bị khóa và khách phải chờ đủ **48 giờ** mới hiện nút `"Hủy yêu cầu"`, kể cả khi gửi lúc nửa đêm (ngoài khung 9:00–17:00) và chưa có bất kì designer nào nhận task.
- **Hướng xử lí:** Cho phép khách hủy yêu cầu bất cứ lúc nào khi `task.status === 'WAITING'` (chưa có designer nhận), hoặc tối thiểu cho phép hủy ngay trong 10 phút đầu / khi đang ngoài giờ làm việc.

### [P1] Bảng nhập danh sách đội bóng trên điện thoại (`390px`) bị tràn ngang và khó nhập
- **Vị trí:** `apps/web/src/components/studio/order-list-step.tsx` (dòng 20–38, 226–294).
- **Vấn đề:**
  - Bảng `min-w-[34rem]` (`544px`) trên màn hình điện thoại `390px` làm khuất cột `Size`, `Tên dài` và nút `Xóa dòng` sang bên phải mà không có gợi ý cuộn ngang.
  - Các ô input trong bảng trống trơn không có `placeholder`, cuộn xuống dòng thứ 10 là mất tiêu đề cột `<thead>`.
  - Hàm `parseRoster` khi dán từ Excel nếu có cột thứ 4 (như *STT* hoặc *Ghi chú*) sẽ tự nối hết vào cột **Tên in sau lưng**.
- **Hướng xử lí:** Chuyển sang bố cục thẻ dòng gọn (2 hàng/người) trên màn hình `< sm`, thêm `placeholder` cho ô Tên/Số, giữ `sticky` cho header bảng trên desktop và cảnh báo/tách cột thừa khi dán Excel.

### [P1] Giao diện chi tiết task của Designer bị ngược thứ tự đọc trên mobile & sót style cũ
- **Vị trí:** `apps/web/src/app/designer/tasks/[id]/page.tsx` (dòng 38–88), `apps/web/src/app/designer/page.tsx` (dòng 187–285).
- **Vấn đề:**
  - Trong DOM của `/designer/tasks/[id]`, khối `TaskChat` + `TaskFinish` (`"Bản cuối"`) đặt trước khối `"Thông tin khách gửi"` rồi đổi chỗ bằng `md:order-2`. Trên điện thoại, Designer mở task ra thấy khung chat và form nộp bài nằm trên đầu, phải cuộn dài xuống dưới mới đọc được đề bài (`Khách cần`, `Ảnh AI khách gửi`, `Câu trả lời của khách`).
  - Cả `/designer` và `/designer/tasks/[id]` còn sót class cũ trước đợt redesign (`text-5xl/6xl font-extrabold`, `border-l-4 border-cobalt`, `border-mist`), lệch hẳn với `DESIGN.md`, và ảnh tham chiếu không có fallback khi tải lỗi.
- **Hướng xử lí:** Đưa phần đề bài của khách lên trước trong DOM (có thể thu gọn bằng accordion trên mobile sau khi đã đọc) và đồng bộ lại UI theo Design System hiện tại.

---

## 3. Các bất cập UI/UX khác theo từng vai trò

### 3.1. Luồng Khách vãng lai & Khách hàng
- **Trang chủ (`/`, `apps/web/src/app/page.tsx`):**
  - Chưa giới thiệu việc **có Designer thật hỗ trợ miễn phí** (khách mới dễ tưởng web chỉ có AI tự động) và chưa hiển thị mức giá khởi điểm (`Từ 95.000 ₫/áo`).
  - Trên mobile `390px`, dòng chữ bên trái thanh top bar bị cắt cụt thành `"Áo bóng chuy..."` (`apps/web/src/components/app-shell.tsx` dòng 283).
- **Thư viện mẫu (`/gallery`, `apps/web/src/app/gallery/page.tsx` & `print-gallery.tsx`):**
  - Có 149 mẫu (~50 mẫu/tab) nhưng chưa có ô tìm kiếm từ khóa hoặc lọc màu/chủ đề.
  - Câu hướng dẫn *"Di chuột vào ảnh bộ thể thao để xem trọn bộ..."* không áp dụng được cho người dùng điện thoại cảm ứng.
- **Cấu hình ban đầu (`/studio`, `apps/web/src/components/studio/design-setup.tsx`):**
  - **Toast đè nút chính:** Toast thông báo (`fixed right-4 bottom-4 z-50` ở `app-shell.tsx` dòng 119) xuất hiện đè thẳng lên cụm nút `"Lưu nháp"` / `"Tạo mẫu đầu tiên"` ở thanh đáy cố định (`design-setup.tsx` dòng 635).
  - **URL bị lệch khi đổi loại áo:** Bấm chip đổi từ `Áo đá bóng` sang `Áo in hình` chỉ đổi state mà giữ nguyên query cũ `?loai=FOOTBALL&mau=...` trên URL; tải lại trang sẽ bị quay về loại áo cũ.
- **Không gian thiết kế (`/design/[id]`):**
  - **Không tự cuộn lên đầu trang khi qua bước mới:** `apps/web/src/app/design/[id]/page.tsx` (dòng 86–88) chỉ `scrollTo(0)` theo `id`, không cuộn khi đổi `?buoc=1` → `?buoc=2` → `?buoc=3`.
  - **Placeholder lệch loại sản phẩm:** Đang sửa `Áo in hình` nhưng ô `"Bạn muốn sửa gì ở ảnh này?"` vẫn gợi ý *"làm logo to hơn, đổi cổ áo sang cổ tròn"* (`design-studio.tsx` dòng 336).
  - **Nhãn `"1 lượt"` cạnh nút `"Vẽ lại chữ"` chưa rõ nghĩa:** Nên ghi thống nhất `"Dùng 1 lượt"` hoặc `"Tốn 1 lượt"`.
  - **Tên góc thứ 3 chưa nhất quán:** Bước 1 gọi là `"Cận logo"` / `"Cận hình in"`, Bước 3 gọi là `"Ảnh cận"`, trang Đơn hàng gọi là `"Cận cảnh"`.
- **Danh sách thiết kế (`/designs`, `apps/web/src/app/designs/page.tsx`):**
  - Chỉ hiện hình áo trơn mặc định (`ColouredShirtPreview`), không hiện ảnh thiết kế thật mà khách đã tạo nên nhiều bản nháp nhìn giống hệt nhau.
  - Bản nháp chưa nhập Bước 2 bị hiển thị lỗi chuỗi `"Size  · SL 0"`, áo thể thao vẫn hiện tên màu danh mục đầu tiên.
  - Chưa có thời gian cập nhật, lọc trạng thái (`Đang làm` / `Đã chốt`) và nút xóa bản nháp.
- **Đăng nhập / Đăng kí (`apps/web/src/components/auth-form.tsx`):**
  - Khi chuyển sang chế độ `"Đăng kí"` trong modal, tiêu đề modal bên ngoài vẫn giữ là `"Đăng nhập FaxTech"` / `"Đăng nhập để tạo mẫu"`.
  - Thiếu nút ẩn/hiện mật khẩu (mật khẩu yêu cầu >= 10 kí tự nên dễ gõ nhầm trên mobile) và hướng dẫn khi quên mật khẩu.

### 3.2. Luồng Quản lí (`/admin/*`)
- **Trang `/admin` (`apps/web/src/app/admin/page.tsx`):** Ghi *"Bấm vào thẻ để đến trang xử lí"* nhưng 2/7 thẻ (`Doanh thu đã chốt`, `Phiên thiết kế`) không bấm được mà có giao diện giống hệt 5 thẻ kia.
- **Bảng dữ liệu trên màn hình nhỏ (`order-desk.tsx`, `admin/products/page.tsx`):** Trên mobile, bảng `/admin/orders` và `/admin/products` bị tràn ngang làm khuất cột `Tổng tiền`, `Trạng thái` và nút `"Sửa"`.
- **Bộ lọc trạng thái `/admin/orders`:** Trộn phẳng cả 10 trạng thái CSKH và Xưởng vào chung một `<select>`, nên tách `<optgroup>` (`Khâu xác nhận đơn` / `Khâu sản xuất tại xưởng`).
- **Trang `/admin/discount-codes`:** Nút `"Sinh mã ngẫu nhiên"` đặt rời bên dưới ô nhập thay vì nằm cùng hàng với ô mã; thông báo tạo mã thành công nằm khuất bên dưới màn hình.

### 3.3. Luồng Xưởng sản xuất (`/workshop`, `/workshop/[id]`)
- **Thiếu nút tải file in trực tiếp (`apps/web/src/components/order-desk.tsx` dòng 264–275):** Xưởng phải bấm mở từng ảnh sang tab mới để lưu thủ công; nên thêm nút **"Tải ảnh"** trên từng góc và xuất bảng danh sách in tên/số cầu thủ.
- **Thẻ đơn ngoài danh sách `/workshop` quá ít thông tin (`apps/web/src/components/workshop-desk.tsx` dòng 111–119):** Ô tìm kiếm cho tìm theo *tên khách* và *sản phẩm*, nhưng dòng kết quả chỉ hiện `Mã đơn` + `Số lượng` + `Trạng thái`, không hiện tên dòng áo (`Áo đá bóng` / `Áo in hình`) và tên người nhận.
- **Trang `/support` dùng chung gợi ý của Khách cho Nhân sự (`apps/web/src/components/tickets.tsx`):** Designer và Xưởng vào `/support` vẫn thấy ví dụ *"Tư vấn chọn size cho lớp 40 người"*.

---

## 4. Rà soát các khối giao diện thừa & Text thừa cần cắt gọn

### 4.1. Các khối giao diện / nút / màn hình thừa (Nên bỏ hoặc gộp)

| Thành phần thừa | Vị trí file | Lý do thừa & Đề xuất |
|---|---|---|
| **Khung `EmptyState` dưới form `/support`** | `components/tickets.tsx` (dòng 32–40) | Khách vào `/support` đã thấy form gửi câu hỏi ngay phía trên; hiện thêm khung to bên dưới chỉ để nhắc *"hãy gửi câu hỏi ở trên"* là dư thừa. **Ẩn `EmptyState` khi `!admin` và chưa có ticket.** |
| **Thanh Top Bar xám `36px` + 2 cột text tĩnh ở Footer** | `components/app-shell.tsx` (dòng 281–297, 374–417) | Cùng 3 tên dòng áo và 3 quy tắc cọc được lặp lại cả ở đỉnh trang lẫn chân trang (chữ chết không bấm được), chiếm chiều dọc khi làm việc ở `/studio` và bị cắt chữ trên mobile. **Bỏ Top Bar `36px` (hoặc chỉ để ở `/`) và rút Footer thành 1 hàng gọn.** |
| **Hàng 3 nút chữ chọn loại áo giữa Trang chủ** | `app/page.tsx` (dòng 22–24) | Nằm kẹp ngay giữa Hero và 3 kệ ảnh mẫu của đúng 3 dòng áo đó. **Bỏ hàng 3 nút chữ không ảnh này** để đẩy kệ ảnh sản phẩm lên cao hơn. |
| **Hộp xám nhắc quy trình thứ 3 ở cột phải `/studio`** | `components/studio/design-setup.tsx` (dòng 629–631) | Nằm dưới thẻ Preview và thẻ Giá chỉ để thuyết minh trước về bước duyệt 3 góc sau đó. **Bỏ hẳn hộp này.** |
| **Vòng tròn đánh số `1, ✓, 3, ✓, 5` trên thẻ `/studio`** | `components/studio/design-setup.tsx` (dòng 60–67) | Các mục không bắt buộc tự hiện dấu `✓` từ đầu làm dãy số bị nhảy cóc (`1 → ✓ → 3 → ✓ → 5`). **Bỏ vòng tròn số trên tiêu đề thẻ.** |
| **Nút `"Áo của tôi"` góc phải trang `/orders`** | `app/orders/page.tsx` (dòng 43–45) | Trùng chức năng với `"Thiết kế của tôi"` ngay trên thanh menu chính, lại dùng nhãn khác tên. **Bỏ nút này.** |
| **Tách rời 2 trang `/admin/orders` và `/admin/workshop`** | `components/admin-workshop.tsx`, `components/app-shell.tsx` | `/admin/workshop` chỉ lọc các đơn đã bàn giao vốn có sẵn trong `/admin/orders`, trang chi tiết lại phải dẫn link ngược về `/admin/orders/[id]`. **Có thể gộp thành tab lọc nhanh `"Đang ở xưởng"` trong `/admin/orders`**, giúp sidebar 11 mục gọn hơn. |
| **Nút `"Làm mới"` và nút `"Tìm kiếm"` rời** | `app/admin/discount-codes/page.tsx` (dòng 40), `components/admin-workshop.tsx` (dòng 61, 80) | Dữ liệu đã tự động cập nhật qua Socket.IO và sau khi tạo mới; tìm kiếm nên lọc trực tiếp khi gõ như `/workshop`. **Bỏ các nút thủ công này.** |
| **Khối cấu hình `"Màu"` của Áo đá bóng / Bóng chuyền** | `app/admin/products/page.tsx` (dòng 72, 208–213) | Hai dòng áo đội đã bỏ bước chọn màu danh mục (`colourFromDesign`). **Ẩn cấu hình màu khi `shirtType !== 'PRINTED'`.** |

### 4.2. Các đoạn Text thừa, lặp ý hoặc mang văn phong "tài liệu hệ thống"

| Màn hình | File | Nội dung hiện tại (Thừa / Lặp / Dài) | Đề xuất chỉnh sửa |
|---|---|---|---|
| **Đặt cọc** (`/design/[id]/dat-coc`) | `dat-coc/page.tsx` (73), `order-panel.tsx` (230–235), `deposit-panel.tsx` (67–70) | Nhắc lại 3 lần liên tiếp trong cùng một màn hình về việc *"Đặt cọc 30%, hệ thống tự gửi đơn cho quản lí xác nhận..."* | **Bỏ đoạn mở đầu dài của `OrderPanel`** (đổi tiêu đề khung thành `"Thông tin nhận hàng"`), chỉ giữ 1 câu ngắn ở phần mã QR. |
| **Câu hỏi thiết kế** (`/studio`) | `studio/design-setup.tsx` (436) | *"Chọn từng mục bên dưới. Size và số lượng bạn chọn ở bước sau."* | **Xóa** (thanh `StepBar` ngay phía trên đã ghi rõ `1 Thiết kế → 2 Số lượng và size`). |
| **Câu hỏi thiết kế** (`/studio`) | `studio/design-setup.tsx` (460) | *"Chọn một mẫu có sẵn, tải hình của bạn lên hoặc mô tả hình bạn muốn."* | **Xóa** (đọc lại đúng tên 3 thành phần nằm ngay bên dưới). |
| **Câu hỏi thiết kế** (`/studio`) | `studio/design-setup.tsx` (531–533) | Tiêu đề thẻ `<h2>Logo</h2>` rồi ngay dưới lại in `<p>Logo</p>` | **Xóa dòng `<p>Logo</p>` bị lặp.** |
| **Câu hỏi thiết kế** (`/studio`) | `studio/design-setup.tsx` (545) | *"Logo chỉ có hình. Muốn có chữ trong logo, hãy ghi chữ đó trong ngoặc kép, ví dụ: đầu sói, chữ "SÓI XÁM"."* | **Xóa dòng chú thích**, đưa ví dụ thẳng vào `placeholder` của ô nhập. |
| **Số lượng & size** (Bước 2) | `studio/order-list-step.tsx` (174–176) | *"Cho biết số áo trước. Đặt 1 áo thì chỉ cần chọn size; từ 2 áo trở lên, bạn điền từng người: tên, số áo, size. Tên sẽ được in sau lưng."* | Rút gọn còn 1 câu: *"Nhập tổng số áo cần đặt, hoặc dán nhanh danh sách từ Excel."* |
| **Duyệt 3 góc** (`/design/[id]`) | `components/product-views.tsx` (134–137, 184–186) | Lặp dòng cảnh báo `AiTextNote` dưới từng tấm ảnh có chữ; câu giải thích vị trí logo dài dòng. | Chỉ đặt **1 dòng `AiTextNote` chung** cho lưới 3 góc; rút gọn câu logo: *"Áo thật sẽ in logo đúng vị trí bạn đã chọn."* |
| **Designer nộp bài** | `components/task-finish.tsx` (156–158) | *"Bắt buộc có mô tả hoặc ảnh mặt sau, vì AI cần biết mặt sau để tạo góc này."* | Bỏ giải thích cơ chế AI nội bộ, đổi nhãn gọn thành: *"Mặt sau (nhập mô tả hoặc tải ảnh)"*. |
| **Đơn sản xuất** (`/workshop`) | `components/workshop-desk.tsx` (73), `components/admin-workshop.tsx` (72) | *"Mỗi trang tối đa 20 đơn. Tìm kiếm và bộ lọc áp dụng trên toàn bộ đơn của xưởng."* / *"Số đơn ở từng công đoạn, tính trên toàn bộ đơn..."* | **Xóa hẳn** các câu giải thích cơ chế phân trang và đếm số lượng. |
| **Quản trị** (`/admin/*`) | `admin/page.tsx` (47), `admin/designers/page.tsx` (21), `admin/tasks/page.tsx` (59), `admin/discount-codes/page.tsx` (40–52) | Các câu `PageTitle` giải thích luật backend dài dòng; checkbox dài 18 từ ở `/admin/tasks`; 3 cụm hướng dẫn lặp nhau ở form mã giảm giá. | Rút nhãn checkbox thành `"Chỉ task cần chú ý"`; xóa các câu thuyết minh quy tắc đã tự thể hiện qua trạng thái nút. |

---

## 5. Lộ trình thực hiện đề xuất (Checklist)

> **Lưu ý khi sửa giao diện:** Kiểm tra các bộ chọn text tiếng Việt và `data-testid` đang dùng trong `e2e/` (`designer-branch.spec.ts`, `team-list.spec.ts`, `template-flow.spec.ts`) để cập nhật đồng bộ, đảm bảo toàn bộ E2E test luôn pass.

### Đợt 1 — Gỡ điểm nghẽn luồng đặt hàng & Dọn gọn chữ/khối thừa (Quick Wins)
- [ ] Thêm phương án liên hệ / gửi yêu cầu dự phòng khi cổng thanh toán chưa khả dụng ở `/design/[id]/dat-coc`, đồng thời gộp gọn 3 đoạn text lặp "đặt cọc 30%".
- [ ] Sửa thông điệp giá tạm tính theo đúng trạng thái ở Bước 2 (`OrderListStep` / `PriceLine`) và khóa nút tiếp tục khi tổng áo bằng `0`.
- [ ] Cho phép khách hủy yêu cầu Designer ngay khi task vẫn đang ở trạng thái `WAITING` (chưa ai nhận).
- [ ] Tự cuộn lên đầu trang khi chuyển bước `?buoc=1/2/3` và chỉnh vị trí Toast không đè lên thanh nút cố định dưới đáy `/studio`.
- [ ] Dọn các khối & text thừa: ẩn `EmptyState` ở `/support` khi chưa có ticket, bỏ Top Bar `36px` (hoặc chỉ giữ ở `/`), gọn Footer, bỏ vòng tròn số nhảy cóc + chữ `Logo` lặp + hộp hướng dẫn thừa ở `/studio`, bỏ nút `"Áo của tôi"` ở `/orders`.

### Đợt 2 — Tối ưu Mobile, Designer & Trang quản lí thiết kế của khách
- [ ] Chuyển bảng danh sách cầu thủ ở Bước 2 sang giao diện thẻ dòng gọn trên màn hình điện thoại `< sm`, thêm `placeholder` và kiểm tra cột dư khi dán Excel.
- [ ] Đảo thứ tự DOM trang `/designer/tasks/[id]` để đề bài của khách luôn nằm trên khung chat trên mobile, đồng bộ giao diện `/designer` & `/designer/tasks/[id]` theo Design System mới.
- [ ] Hiển thị ảnh thumbnail thiết kế thật trên `/designs`, xử lí chuỗi rỗng `"Size  · SL 0"`, thêm bộ lọc trạng thái và xóa bản nháp.
- [ ] Cập nhật động tiêu đề modal Đăng nhập / Đăng kí và thêm nút hiện/ẩn mật khẩu.

### Đợt 3 — Tối ưu Trang chủ, Thư viện mẫu & Vận hành (Admin / Xưởng)
- [ ] Bổ sung giới thiệu *AI + Designer thật* và giá khởi điểm trên Trang chủ `/`; thêm ô tìm kiếm nhanh trên `/gallery`.
- [ ] Thêm nút tải ảnh in trực tiếp trên `/workshop/[id]` và hiển thị tên dòng áo + tên khách ngay trên danh sách `/workshop`.
- [ ] Tinh gọn các trang `/admin/*`: làm rõ thẻ KPI bấm được ở `/admin`, ẩn cấu hình màu cho áo thể thao ở `/admin/products`, rút gọn text hướng dẫn hệ thống và cân nhắc gộp `/admin/workshop` vào `/admin/orders`.
