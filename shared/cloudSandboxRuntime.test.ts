import { describe, expect, it } from "vitest";
import { BrowserVirtualRuntime } from "./cloudSandboxRuntime";

describe("BrowserVirtualRuntime", () => {
  it("starts at /workspace and executes the allowlisted shell", () => {
    const runtime = new BrowserVirtualRuntime();

    expect(runtime.getCwd()).toBe("/workspace");
    expect(runtime.execute("pwd")).toEqual({ output: "/workspace" });
    expect(runtime.execute("whoami")).toEqual({ output: "opeclax" });
  });

  it("creates, reads, saves and removes files in memory", () => {
    const runtime = new BrowserVirtualRuntime();

    expect(runtime.execute("touch notes.txt").tone).toBe("success");
    expect(runtime.execute("cat notes.txt").output).toBe("");
    expect(runtime.saveFile("/workspace/notes.txt", '{"ok":true}')).toBe(true);
    expect(runtime.execute("cat notes.txt").output).toBe('{"ok":true}');
    expect(runtime.execute("rm notes.txt").tone).toBe("success");
    expect(runtime.execute("cat notes.txt").tone).toBe("error");
  });

  it("fails closed for commands outside the allowlist", () => {
    const runtime = new BrowserVirtualRuntime();
    const result = runtime.execute("curl https://example.com");

    expect(result.tone).toBe("error");
    expect(result.output).toContain("command not available");
  });

  it("refuses to remove the filesystem root", () => {
    const runtime = new BrowserVirtualRuntime();
    const result = runtime.execute("rm /");

    expect(result).toEqual({ output: "rm: refusing to remove filesystem root", tone: "error" });
    expect(runtime.execute("ls").output).toContain("README.md");
  });

  it("supports directory navigation and reset", () => {
    const runtime = new BrowserVirtualRuntime();

    expect(runtime.execute("mkdir demos").tone).toBe("success");
    expect(runtime.execute("cd demos").output).toBe("");
    expect(runtime.getCwd()).toBe("/workspace/demos");
    runtime.reset();
    expect(runtime.getCwd()).toBe("/workspace");
    expect(runtime.execute("ls").output).not.toContain("demos/");
  });
});
