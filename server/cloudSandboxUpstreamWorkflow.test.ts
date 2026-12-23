import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(
  new URL(
    "../.github/workflows/opeclax-cloud-sandbox-upstream.yml",
    import.meta.url
  ),
  "utf8"
);

// This workflow verifies a specific upstream revision, not a moving PR ref.
const agenticMvpCommit =
  "e43bfad1b9807c3811f91b2f0c71f0ece6eaa5e871bb784d1f9890750d511b73";

const dispatchInput = workflow.match(
  /^ {6}source_sha:\n((?:^ {8}.*\n)+)/m
)?.[1];
const dispatchDefault = dispatchInput?.match(/^\s*default:\s*(\S+)$/m)?.[1];

// Inspect only the two expressions that select a revision. An input must
// take precedence over the fallback, and both jobs must use the same pin.
const sourceSelector =
  /^\$\{\{\s*inputs\.source_sha\s*\|\|\s*'([0-9a-f]+)'\s*\}\}$/;

describe("upstream Agentic MVP preview workflow", () => {
  it("offers the exact PR 25 revision for manual dispatch", () => {
    expect(dispatchDefault).toBe(agenticMvpCommit);
    expect(dispatchInput).toMatch(/^\s*description:.*\bPR #25\b/m);
    expect(workflow).toMatch(/^ {4}name: Verify upstream PR #25 source$/m);
  });

  it("honors an explicit revision and verifies the pinned revision on pushes", () => {
    const selector = workflow.match(/^\s*SOURCE_SHA:\s*(.+)$/m)?.[1];

    expect(selector?.match(sourceSelector)?.[1]).toBe(agenticMvpCommit);
  });

  it("downloads the artifact for the same revision it verified", () => {
    const upload = workflow.match(
      /uses: actions\/upload-artifact@[^\n]+\n\s+with:\n\s+name: (.+)/
    )?.[1];
    const download = workflow.match(
      /uses: actions\/download-artifact@[^\n]+\n\s+with:\n\s+name: (.+)/
    )?.[1];
    const uploadedPrefix = upload?.match(
      /^(\S+?)\$\{\{\s*env\.SOURCE_SHA\s*\}\}$/
    )?.[1];

    const [, downloadedPrefix, selector] =
      download?.match(/^(\S+?)(\$\{\{.*\}\})$/) ?? [];

    expect(downloadedPrefix).toBeDefined();
    expect(downloadedPrefix).toBe(uploadedPrefix);
    expect(selector?.match(sourceSelector)?.[1]).toBe(agenticMvpCommit);
  });

  it("deploys to the Agentic MVP preview branch and cannot fall back to the project default", () => {
    const command = workflow.match(/^\s*command:\s*(pages deploy .+)$/m)?.[1];
    const branches = Array.from(
      command?.matchAll(/\s--branch(?:=|\s+)(\S+)/g) ?? [],
      ([, branch]) => branch
    );

    expect(branches).toEqual(["feat/agentic-mvp-preview"]);
  });
});
