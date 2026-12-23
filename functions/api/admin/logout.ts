import { cookieHeader } from "../../_shared/admin-auth";

export const onRequestPost: PagesFunction = async () => Response.json({ success: true }, {
  headers: { "Set-Cookie": cookieHeader("", 0), "Cache-Control": "no-store" },
});
