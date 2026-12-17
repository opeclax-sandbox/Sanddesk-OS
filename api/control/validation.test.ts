import { describe, expect, it } from "vitest";
import { isUuid, normalizeSlug } from "./validation";

describe("control API validation", () => {
  it("normalizes project names into safe URL slugs", () => {
    expect(normalizeSlug("Sanddesk Control Center")).toBe("sanddesk-control-center");
    expect(normalizeSlug("Điều khiển dự án")).toBe("dieu-khien-du-an");
    expect(normalizeSlug("  API / Runtime  ")).toBe("api-runtime");
  });

  it("accepts UUIDs and rejects malformed project identifiers", () => {
    expect(isUuid("8f8f3b5d-0f16-4e20-9b3c-7a2f8c0a5b10")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });
});
