Bài tập 4.1 – Setup Custom UI Project

Mục tiêu: Thực hành setup từ đầu, hiểu cấu trúc thư mục và quy trình build.

Yêu cầu:

Tạo Forge app mới dùng Custom UI template cho jira:issuePanel

Kiểm tra: cấu trúc thư mục đúng (manifest.yml, src/, static/app/)

Trong vite.config.js: xác nhận có base: "./" — nếu không có thì thêm vào

Build React app: cd static/app && npm run build

Deploy và cài lên Jira site dev

Mở panel trong Jira — phải thấy nội dung (dù chỉ là Hello World)

Câu hỏi học viên phải trả lời:

Điều gì xảy ra nếu bỏ base: "./" trong vite.config.js? Hãy thử xóa và kiểm chứng.

Tại sao resources[].path trỏ đến /build chứ không phải /src?