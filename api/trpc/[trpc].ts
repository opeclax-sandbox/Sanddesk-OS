import type { IncomingMessage, ServerResponse } from "node:http";
import app from "../_app.js";

export default function handler(req: IncomingMessage, res: ServerResponse) {
  app(req as never, res as never);
}
