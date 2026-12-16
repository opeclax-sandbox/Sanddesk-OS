import { z } from "zod";
import { invokeLLM } from "./_core/llm";
import { protectedProcedure, router } from "./_core/trpc";

export const aiRouter = router({
  chat: protectedProcedure
    .input(z.object({
      prompt: z.string().trim().min(1).max(8000),
      code: z.string().max(16000).optional(),
      filePath: z.string().max(240).optional(),
      mode: z.enum(["agent", "copilot"]),
    }))
    .mutation(async ({ input }) => {
      const system = input.mode === "agent"
        ? "You are Sanddesk AI Agent, a careful senior software engineer. Analyze the supplied repository context and request. Return a concise plan, risks, and when code changes are requested provide a unified diff in a fenced diff block. Never claim to have edited files, run commands, tests, or deployed anything. The user must review and apply changes."
        : "You are Sanddesk AI Copilot. Help explain, complete, refactor, and debug the selected code. Give focused suggestions and code snippets. Never claim to have changed files or executed code.";
      const context = [
        input.filePath ? `Active file: ${input.filePath}` : "",
        input.code ? `Selected editor content:\n${input.code}` : "",
        `Request:\n${input.prompt}`,
      ].filter(Boolean).join("\n\n");
      const result = await invokeLLM({
        messages: [{ role: "system", content: system }, { role: "user", content: context }],
        maxTokens: 1800,
      });
      const content = result.choices?.[0]?.message?.content;
      const answer = typeof content === "string"
        ? content
        : Array.isArray(content)
          ? content.filter(part => part.type === "text").map(part => part.text).join("\n")
          : "";
      if (!answer.trim()) throw new Error("AI provider returned an empty response");
      return { answer, model: result.model };
    }),
});
