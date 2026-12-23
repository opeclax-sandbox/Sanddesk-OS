import { describe, expect, it } from "vitest";
import { independentProjects } from "./projectRegistry";

describe("independent project registry", () => {
  it("contains the eleven separately owned repositories", () => {
    expect(independentProjects).toHaveLength(11);
    expect(new Set(independentProjects.map((project) => project.id)).size).toBe(11);
    expect(new Set(independentProjects.map((project) => project.repoUrl)).size).toBe(11);
  });

  it("keeps each repository link aligned with its owner and repository name", () => {
    for (const project of independentProjects) {
      expect(project.repoUrl).toBe(`https://github.com/${project.owner}/${project.repository}`);
    }
  });

  it("does not invent website or deployment URLs", () => {
    for (const project of independentProjects) {
      expect(project).not.toHaveProperty("websiteUrl");
      expect(project).not.toHaveProperty("deploymentUrl");
    }
  });
});
