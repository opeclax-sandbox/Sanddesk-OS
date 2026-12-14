# Sanddesk OS

React / Express / tRPC / Drizzle starter, adapted from the Sandbox web-db-user template.

- `pnpm dev`: development server; honors `PORT` (default 3000).
- `pnpm build` / `pnpm start`: build and serve `dist/index.js` and `dist/public/`.
- `pnpm db:migrate`: apply checked-in migrations. `pnpm db:push`: generate and apply new schema changes.
- `pnpm check` / `pnpm test`: types and application tests.
- `pnpm pages:sync`: build static app rồi đồng bộ asset vào `/docs` để GitHub Pages phục vụ bản mới; mặc định giữ landing page tùy biến tại `docs/index.html`.
- `pnpm pages:check`: build static app và kiểm tra asset trong `/docs` đã đồng bộ với `dist/public` chưa; landing page và `.nojekyll` được giữ riêng.
- `pnpm pages:sync -- --no-build`: đồng bộ lại từ build có sẵn trong `dist/public` mà không build lại.
- `pnpm pages:sync -- --replace-index`: thay cả `docs/index.html` bằng index của static build nếu muốn GitHub Pages mở trực tiếp ứng dụng thay vì landing page.

## GitHub Pages

Ứng dụng có một nguồn build duy nhất trong thư mục dự án. Script `scripts/sync-github-pages.mjs` giữ `client/`, `public/` và các file cấu hình ở thư mục gốc làm nguồn, sau đó sao chép output static sang `/docs`. Landing page `docs/index.html` là lớp trình bày riêng, được giữ nguyên qua mỗi lần sync; các asset build trong `/docs` là file sinh tự động.

```bash
pnpm pages:sync
git add docs package.json README.md scripts/sync-github-pages.mjs
git commit -m "Sync GitHub Pages build"
git push origin main
```

Để kiểm tra trong CI hoặc trước khi commit:

```bash
pnpm pages:check
```

GitHub Pages cần được cấu hình thủ công với **Branch: `main`** và **Folder: `/docs`**.

Start with the Webdev skill's default-template guide. Platform login, storage, payments and service contracts live in its shared references; read the relevant capability before extending its helper.

`server/_core/publicConfig.ts` exposes only named public runtime values. Private keys stay server-side. The platform serves managed `/manus-storage/` assets; the application does not register a second proxy.

Platform configuration is readable and editable through `webdev.config`. Default settings are initial values, not enforced constraints. The agent may modify the files, commands and configuration or follow the flexible guide for another stack.


## Agentic MVP Preview

Open the Agent Hub from the desktop launcher or visit `/agents`. The MVP includes agent roster management, a node-based workflow editor, deterministic local simulation, and a timestamped run log. State is saved in browser localStorage. This first phase intentionally does not execute shell commands, control a GUI, call external APIs, or persist runs server-side.
