# Exam Helper Stealth (Chrome Extension - Manifest V3)

Tiện ích mở rộng trên trình duyệt giúp tra cứu nhanh câu hỏi và đáp án ngay trên trang web thông qua kho dữ liệu offline (`data.js`), tự động lưu bộ nhớ đệm (`cache`) và tự động hỏi **Gemini API** khi không tìm thấy câu hỏi trong kho.

---

## 1. Cấu trúc thư mục

```text
exam-helper-stealth/
├── manifest.json   # Cấu hình tiện ích Chrome (Manifest V3)
├── data.js         # Kho dữ liệu câu hỏi & đáp án offline (QUESTION_BANK)
├── content.js      # Giao diện bảng nổi, xử lý bôi đen, tìm kiếm & hiển thị
├── background.js   # Service worker xử lý gọi Gemini API
└── README.md       # Tài liệu hướng dẫn sử dụng
```

---

## 2. Cấu hình Gemini API Key

1. Mở file `background.js`.
2. Tìm dòng `DEFAULT_API_KEY` ở đầu file và dán API key của bạn vào giữa dấu ngoặc kép:
   ```javascript
   const DEFAULT_API_KEY = "YOUR_GEMINI_API_KEY";
   const DEFAULT_MODEL = "gemini-3.5-flash-lite";
   ```
3. Lưu file lại.

> **Lưu ý:** Không chia sẻ công khai thư mục chứa file `background.js` nếu bạn đã dán trực tiếp API key vào bên trong.

---

## 3. Cách cài đặt trên Chrome / Edge

1. Mở trình duyệt và truy cập địa chỉ: `chrome://extensions`
2. Bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
3. Bấm **Tải tiện ích đã giải nén (Load unpacked)** và chọn thư mục chứa các file của extension.
4. Mở trang web cần tra cứu (nếu trang đã mở sẵn từ trước, hãy nhấn **F5** để tải lại trang).

*(Mỗi khi chỉnh sửa `data.js`, `content.js` hoặc `background.js`, bạn cần vào lại `chrome://extensions` bấm biểu tượng **Reload** trên thẻ extension và nhấn **F5** ở trang web).*

---

## 4. Hướng dẫn sử dụng

* **Bật / Tắt bảng tra cứu:** Nhấn tổ hợp phím **`Alt + X`** (hoặc nhấn **`Esc`** để đóng nhanh khi bảng đang mở).
* **Tự động tìm khi bôi đen:** Khi bảng đang mở, chỉ cần bôi đen đoạn câu hỏi trên trang web, tiện ích sẽ tự động điền vào ô tìm kiếm và trả về kết quả:
  1. **Ưu tiên 1 (Offline):** Tìm khớp chính xác hoặc gần giống trong `data.js`.
  2. **Ưu tiên 2 (Cache):** Nếu không có trong kho offline, kiểm tra câu hỏi đã từng hỏi Gemini trước đó.
  3. **Ưu tiên 3 (Gemini API):** Nếu chưa có trong cache và nút **`AI: ON`** đang bật, tự động gửi câu hỏi cho Gemini trả lời.
* **Copy nhanh đáp án:** Click chuột trực tiếp vào khung đáp án để sao chép vào Clipboard.
* **Nút `AI: ON / OFF`:** Bấm trực tiếp trên thanh tiêu đề của bảng nổi để bật hoặc tắt chế độ tự động gọi Gemini API.
* **Điều chỉnh độ mờ & vị trí:** Kéo thanh trượt biểu tượng 👻 ở góc phải để chỉnh độ trong suốt (`opacity`), hoặc giữ chuột vào thanh tiêu đề để kéo thả bảng đến vị trí mong muốn.

---

## 5. Cách thêm câu hỏi vào kho offline (`data.js`)

Mở file `data.js` và thêm các cặp câu hỏi – đáp án mới vào mảng `QUESTION_BANK` theo định dạng:

```javascript
const QUESTION_BANK = [
  {
    "q": "Nội dung câu hỏi mới?",
    "a": "Nội dung đáp án tương ứng."
  },
  // Các câu hỏi tiếp theo...
];
```

---

## 6. Xử lý một số lỗi thường gặp

* **Bấm `Alt + X` không hiện bảng:** Kiểm tra xem bạn đã **F5** trang web sau khi nạp extension chưa. Lưu ý extension không chạy trên các trang hệ thống như `chrome://...` hoặc trang Tab mới trống.
* **Báo lỗi khi gọi Gemini:** Mở `chrome://extensions`, nhấn vào mục **service worker** trên thẻ tiện ích để mở Console và xem chi tiết phản hồi lỗi từ API (kiểm tra lại API key, tên model hoặc hạn mức sử dụng).