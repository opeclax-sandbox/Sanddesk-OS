export type CloudSandboxEntry = {
  path: string;
  kind: "file" | "folder";
  content?: string;
};

export type CloudSandboxCommandResult = {
  output: string;
  tone?: "muted" | "error" | "success";
};

export type CloudSandboxRuntimeAdapter = {
  readonly mode: "browser-virtual";
  getEntries(): CloudSandboxEntry[];
  getCwd(): string;
  execute(command: string): CloudSandboxCommandResult;
  reset(): void;
  saveFile(path: string, content: string): boolean;
};

export const cloudSandboxSeedEntries = (): CloudSandboxEntry[] => [
  { path: "/workspace", kind: "folder" },
  { path: "/workspace/README.md", kind: "file", content: "# OPECLAX Workspace\n\nWelcome to your browser workspace.\n" },
  { path: "/workspace/package.json", kind: "file", content: '{\n  "name": "my-workspace",\n  "private": true,\n  "version": "0.1.0"\n}\n' },
  { path: "/workspace/src", kind: "folder" },
  { path: "/workspace/src/index.ts", kind: "file", content: 'console.log("Hello from OPECLAX");\n' },
  { path: "/workspace/config.json", kind: "file", content: '{\n  "runtime": "browser-virtual",\n  "network": false,\n  "persist": false\n}\n' },
];

export class BrowserVirtualRuntime implements CloudSandboxRuntimeAdapter {
  readonly mode = "browser-virtual" as const;
  private entries: CloudSandboxEntry[];
  private cwd = "/workspace";

  constructor(entries: CloudSandboxEntry[] = cloudSandboxSeedEntries()) {
    this.entries = entries.map((entry) => ({ ...entry }));
  }

  getEntries() {
    return this.entries.map((entry) => ({ ...entry }));
  }

  getCwd() {
    return this.cwd;
  }

  reset() {
    this.entries = cloudSandboxSeedEntries();
    this.cwd = "/workspace";
  }

  saveFile(path: string, content: string) {
    const file = this.entries.find((entry) => entry.path === path && entry.kind === "file");
    if (!file) return false;
    file.content = content;
    return true;
  }

  private resolvePath(target: string) {
    if (!target || target === ".") return this.cwd;
    if (target === "~") return "/home/opeclax";
    if (target === "..") return this.cwd.slice(0, this.cwd.lastIndexOf("/")) || "/";
    if (target.startsWith("/")) return target.replace(/\/+/g, "/").replace(/\/+$/, "") || "/";
    return `${this.cwd}/${target}`.replace(/\/+/g, "/");
  }

  execute(command: string): CloudSandboxCommandResult {
    const input = command.trim();
    if (!input) return { output: "" };
    const [name, ...args] = input.split(/\s+/);

    if (name === "help") {
      return {
        output: "Available: help, pwd, ls, cd, echo, whoami, uname, date, cat, touch, mkdir, rm, clear, status\nFile writes are kept in this tab's in-memory workspace only.",
      };
    }
    if (name === "clear") return { output: "" };
    if (name === "pwd") return { output: this.cwd };
    if (name === "whoami") return { output: "opeclax" };
    if (name === "uname") return { output: "OPECLAX browser-virtual (not a Linux kernel)" };
    if (name === "date") return { output: new Date().toString() };
    if (name === "status") {
      return {
        output: "Runtime: browser-virtual\nIsolation: browser JavaScript context\nNetwork: disabled\nPersistence: session memory\nLinux VM: not connected",
      };
    }
    if (name === "echo") return { output: input.slice(5) };
    if (name === "ls") {
      const parentPrefix = this.cwd === "/" ? "/" : `${this.cwd}/`;
      const visible = this.entries.filter((entry) => {
        const parent = entry.path.slice(0, entry.path.lastIndexOf("/")) || "/";
        return parent === this.cwd;
      });
      return {
        output: visible
          .map((entry) => {
            const label = entry.path.slice(parentPrefix.length).split("/")[0];
            return entry.kind === "folder" ? `${label}/` : label;
          })
          .join("  ") || "(empty)",
      };
    }
    if (name === "cd") {
      const next = this.resolvePath(args[0] || "/workspace");
      if (this.entries.some((entry) => entry.path === next && entry.kind === "folder") || next === "/") {
        this.cwd = next;
        return { output: "" };
      }
      return { output: `cd: no such directory: ${next}`, tone: "error" };
    }
    if (name === "cat") {
      const path = this.resolvePath(args[0] || "");
      const file = this.entries.find((entry) => entry.path === path && entry.kind === "file");
      if (file) return { output: file.content || "" };
      return { output: `cat: file not found: ${path}`, tone: "error" };
    }
    if (name === "touch" || name === "mkdir") {
      const path = this.resolvePath(args[0] || (name === "touch" ? "new-file.txt" : "new-folder"));
      if (this.entries.some((entry) => entry.path === path)) {
        return { output: `${name}: already exists: ${path}`, tone: "error" };
      }
      this.entries.push({
        path,
        kind: name === "mkdir" ? "folder" : "file",
        content: name === "touch" ? "" : undefined,
      });
      return {
        output: name === "mkdir" ? `created directory ${path}` : `created file ${path}`,
        tone: "success",
      };
    }
    if (name === "rm") {
      if (!args[0]) return { output: "rm: missing operand", tone: "error" };
      const path = this.resolvePath(args[0]);
      if (path === "/") return { output: "rm: refusing to remove filesystem root", tone: "error" };
      this.entries = this.entries.filter((entry) => entry.path !== path && !entry.path.startsWith(`${path}/`));
      return { output: `removed ${path}`, tone: "success" };
    }
    return {
      output: `${name}: command not available in browser-virtual shell. Type help.`,
      tone: "error",
    };
  }
}
