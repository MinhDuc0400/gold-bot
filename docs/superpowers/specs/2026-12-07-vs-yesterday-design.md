# So với hôm qua — thiết kế ngắn

## Mục đích
Đọc tin sáng xong phải biết giá đang tăng hay giảm so với hôm qua, ngay cạnh từng con số, để quyết định mua/bán vàng miếng và USDT.

## Mục tiêu / không phải mục tiêu
- Mục tiêu: mức đổi so với hôm qua cho (a) giá vàng miếng từng hãng (mua vào / bán ra), (b) vàng thế giới từng nguồn, (c) tỷ giá USDT/VND từng sàn P2P, (d) % chênh lệch SJC bán so với thế giới.
- Không làm (lần này): biểu đồ, cảnh báo ngưỡng, lịch sử dài hơn "hôm qua", vàng nhẫn, tính lãi lỗ mua bán vòng quanh.
- Chống mục tiêu: nếu kho lưu lỗi mà tin nhắn không gửi được, hoặc hiện mức đổi sai/nhầm ngày.

## Ràng buộc
- Vercel serverless, không có bộ nhớ giữa các lần chạy; tin cron + `/gold` phải xong dưới ~10 giây.
- Ít icon; Telegram HTML; mức đổi viết bằng dấu +/− và chữ.
- Không có token Vercel hợp lệ: người dùng tự thêm integration Upstash trong Vercel.

## Các cách đã cân nhắc
1. **Upstash Redis qua Vercel Marketplace (đã chọn).** Đủ dữ liệu cho cả vàng, USDT và chênh lệch; tái dùng được cho biểu đồ/cảnh báo sau này. Cần người dùng thêm integration một lần.
2. Lấy lịch sử từ nguồn: không cần kho nhưng USDT P2P không có lịch sử, phải đọc thêm trang web dễ hỏng.
3. Ghi vào repo GitHub: mỗi lần ghi kích hoạt build mới Vercel, cần token GitHub.

## Thiết kế
- **Kho:** Upstash Redis qua REST (`@upstash/redis`). Đọc URL/token từ biến `KV_REST_API_URL` + `KV_REST_API_TOKEN` hoặc `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (tùy tên integration đặt).
- **Bản chụp (snapshot):** JSON gồm giá từng hãng (mua/bán), từng nguồn vàng thế giới (giá/oz và VND/cây), từng sàn USDT (mua/bán), % chênh lệch SJC. Khóa `snap:YYYY-MM-DD` theo ngày giờ Việt Nam, TTL 14 ngày.
- **Ghi:** mỗi lần `getData()` thành công (cron hoặc `/gold`) ghi đè bản chụp của ngày hôm nay → "hôm qua" = lần đọc cuối cùng của ngày hôm qua.
- **Đọc:** lấy `snap:<hôm qua>`; nếu không có thì bản gần nhất trong 7 ngày trước (ghi rõ ngày trong khung mở rộng khi không phải hôm qua). Không có bản nào → không hiện mức đổi.
- **Hiển thị:** thu gọn: mức đổi của chính hãng/sàn đang hiện, ví dụ `134.000.000 (+500.000)`, bằng nhau thì `(không đổi)`; dòng so với thế giới thêm `(+0,3 điểm)`. Mở rộng: mức đổi cho mọi hãng, mọi nguồn vàng thế giới, từng sàn USDT, kèm ngày so sánh.
- **Lỗi:** kho không kết nối được / hết thời gian (1,5 giây) thì bỏ qua mức đổi, tin vẫn gửi bình thường và ghi log cảnh báo. Ghi bản chụp không chặn việc gửi tin.
- **Kiểm thử:** hàm tính mức đổi và định dạng có test; kho thật chỉ kiểm bằng một lần gọi thử sau khi người dùng cấu hình.

## Để lại cho người xây
Tên chính xác của biến môi trường theo integration thực tế; cách làm tròn "điểm %"; kiểu dữ liệu của snapshot.
