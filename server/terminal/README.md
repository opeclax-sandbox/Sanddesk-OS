# OpenClaw Sandbox Terminal Runtime

Preview của Sanddesk dùng **xterm.js mock mode** mặc định: không thực thi lệnh hệ điều hành và không cần Docker.

Runtime thật là tùy chọn cho một Linux host riêng có Docker. Build image:

```bash
docker build -t openclaw-sandbox:latest ./docker
```

Cài dependencies trong thư mục này rồi chạy:

```bash
cd server/terminal
npm install
OPENCLAW_TERMINAL_IMAGE=openclaw-sandbox:latest node real-terminal.example.mjs
```

Frontend chỉ được nối vào runtime thật khi có WebSocket gateway rõ ràng và biến môi trường triển khai phù hợp. Runtime mẫu có các giới hạn cơ bản: container không có network, 1 CPU, 512 MB RAM, 256 processes, giới hạn kích thước input và resize. Không bật runtime này trong WebDev Preview mặc định; hãy dùng một Linux host/persistent runtime riêng và thêm authentication, TLS/WSS, rate limiting, audit log trước khi public.
