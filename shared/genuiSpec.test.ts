import { describe, expect, it } from "vitest";
import { parseGenUISpec } from "./genuiSpec";

const validSpec = [
  { op: "add", path: "/root", value: "main" },
  { op: "add", path: "/elements/main", value: { type: "Stack", props: { direction: "vertical", gap: "sm" }, children: ["title", "next"] } },
  { op: "add", path: "/elements/title", value: { type: "Heading", props: { title: "Preview" }, children: [] } },
  { op: "add", path: "/elements/next", value: { type: "Button", props: { text: "Continue" }, on: { press: { action: "submitQuery", params: { query: "Continue the task" } } }, children: [] } },
].map((patch) => JSON.stringify(patch)).join("\n");

describe("parseGenUISpec", () => {
  it("applies JSONL patches and validates the component tree", () => {
    const result = parseGenUISpec(validSpec);
    expect(result?.root).toBe("main");
    expect(result?.elements.next.type).toBe("Button");
  });

  it("rejects unknown operations and malformed JSONL", () => {
    expect(parseGenUISpec('{"op":"copy","path":"/root","value":"x"}')).toBeNull();
    expect(parseGenUISpec("{not-json}")).toBeNull();
  });

  it("rejects unresolved children and cyclic trees", () => {
    expect(parseGenUISpec([
      JSON.stringify({ op: "add", path: "/root", value: "main" }),
      JSON.stringify({ op: "add", path: "/elements/main", value: { type: "Stack", children: ["missing"] } }),
    ].join("\n"))).toBeNull();
    expect(parseGenUISpec([
      JSON.stringify({ op: "add", path: "/root", value: "main" }),
      JSON.stringify({ op: "add", path: "/elements/main", value: { type: "Stack", children: ["main"] } }),
    ].join("\n"))).toBeNull();
  });

  it("rejects prototype-pollution pointers and oversized specs", () => {
    expect(parseGenUISpec(JSON.stringify({ op: "add", path: "/elements/__proto__", value: { type: "Text" } }))).toBeNull();
    expect(parseGenUISpec("x".repeat(32001))).toBeNull();
  });
});
