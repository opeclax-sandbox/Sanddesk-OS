# Kế hoạch chi tiết — OPECLAX Cloud Sandbox

## Mục tiêu

Xây dựng Cloud Sandbox web phục vụ preview, đào tạo và phát triển, với ranh giới rõ:

- Giai đoạn 1 chỉ chạy shell và workspace trong trình duyệt.
- Giai đoạn 2 có thể dùng runtime WASM/virtual filesystem.
- Giai đoạn 3 chỉ kết nối Linux microVM sau kiểm toán bảo mật và quyết định chi phí.
- Không dùng VM thật, SSH, process host hoặc storage chưa được xác thực trong preview.

## Giai đoạn 0 — ổn định preview

1. Xác nhận `/cloud` hoạt động trên desktop, tablet và iPhone Safari.
2. Kiểm tra terminal, file CRUD, JSON validation và reset.
3. Chạy `pnpm check`, `pnpm test`, `pnpm build:static` và `pnpm pages:check`.
4. Giữ production deployment và DNS ở trạng thái tắt.

**Tiêu chí hoàn thành:** preview build không lỗi, không có secret trong bundle, không mở host filesystem hoặc network.

## Giai đoạn 1 — Runtime adapter

1. Tách shell interpreter khỏi React bằng `BrowserVirtualRuntime`.
2. Chuẩn hóa interface `CloudSandboxRuntimeAdapter`.
3. Dùng cùng một virtual filesystem cho terminal, file explorer và JSON editor.
4. Thêm unit test cho allowlist, CRUD, điều hướng và reset.
5. Chặn command ngoài allowlist theo nguyên tắc fail closed.

**Tiêu chí hoàn thành:** UI và test cùng dùng một adapter; mọi file trong workspace chỉ tồn tại trong memory/tab.

## Giai đoạn 2 — Persistence và kiểm soát workspace

1. Thêm export/import workspace JSON có schema version và giới hạn kích thước.
2. Bổ sung session-only persistence bằng IndexedDB/localStorage theo lựa chọn người dùng.
3. Thêm giới hạn số entry, kích thước file, độ sâu thư mục và lịch sử command.
4. Thêm telemetry local không chứa nội dung file hoặc secret.
5. Kiểm thử restore, corrupted payload và dung lượng vượt giới hạn.

**Tiêu chí hoàn thành:** người dùng chủ động lưu/khôi phục workspace; dữ liệu hỏng hoặc quá lớn không làm app crash.

## Giai đoạn 3 — Virtual runtime

1. Đánh giá package `just-bash` hoặc runtime tương đương trên browser/WASM.
2. Kiểm tra license, peer dependencies, bundle size và khả năng tương thích Safari.
3. Triển khai adapter sau lớp `CloudSandboxRuntimeAdapter`.
4. Bản đồ command/Node API theo allowlist thay vì chạy toàn bộ process.
5. Đánh dấu mode rõ ràng trong UI và không giữ giả định Linux kernel.

**Tiêu chí hoàn thành:** ít nhất một runtime thay thế hoạt động trong browser, có test parity và không làm thay đổi ranh giới bảo mật.

## Giai đoạn 4 — MicroVM thật

Chỉ thực hiện sau khi có kế hoạch và phê duyệt riêng:

1. Chọn provider miễn phí/thấp chi phí hoặc self-hosted.
2. Thiết kế authenticated session, workspace identity và lifecycle TTL.
3. Cô lập per-workspace, network policy, resource quotas và audit logs.
4. Thêm cleanup timeout, concurrency limit, secret broker và artifact scanning.
5. Kiểm tra abuse, leak, secret exposure và recovery.
6. Viết runbook vận hành, pricing budget và kill switch.

**Tiêu chí hoàn thành:** không có shell host, SSH hoặc secret leak; production/deployment phải có security review và cost approval.

## Backlog độc lập

- Tailscale: yêu cầu người dùng cấp quyền tailnet; không thêm API secret hay peer truy cập giả.
- Google Assistant: giữ chế độ mô phỏng; không gửi truy vấn lên Google thật.
- Visual JSON: chỉ tích hợp package có license/export phù hợp sau kiểm tra bundle.
- GitHub Pages: chỉ sync static assets; không deploy production trước gate.

## Test matrix

| Nhóm | Desktop | iPhone Safari | Trường hợp lỗi |
|---|---|---|---|
| Shell | allowlist và history | keyboard và viewport | command không hỗ trợ |
| Files | CRUD và filter | touch và drawer | duplicate, rm root |
| JSON | parse/save/reset | editor scroll | JSON hỏng |
| Workspace | reset | refresh | corrupted payload |
| Security | bundle scan | private mode | unknown command |

## Thứ tự triển khai đề xuất

1. Hoàn tất adapter và unit test.
2. Thêm persistence opt-in.
3. Thêm runtime virtual thay thế.
4. Chạy security review.
5. Xem xét microVM với bài toán chi phí/triển khai cụ thể.
