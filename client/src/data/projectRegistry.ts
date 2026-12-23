export type IndependentProject = {
  id: string;
  owner: "opeclax-sandbox" | "zskbot";
  repository: string;
  description: string;
  category: "Media" | "Messaging" | "AI" | "Web";
  repoUrl: string;
};

export const independentProjects: readonly IndependentProject[] = [
  { id: "hc-clip", owner: "opeclax-sandbox", repository: "HC.Clip", description: "Independent clip website and media application.", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/HC.Clip" },
  { id: "telegram-hub", owner: "opeclax-sandbox", repository: "telegram-hub", description: "Independent Telegram hub, bot and account management website.", category: "Messaging", repoUrl: "https://github.com/opeclax-sandbox/telegram-hub" },
  { id: "hxx", owner: "opeclax-sandbox", repository: "HXX", description: "Independent HXX website and application.", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/HXX" },
  { id: "hxx-video-api", owner: "opeclax-sandbox", repository: "hxx-video-api", description: "Video API service supporting the HXX ecosystem; remains a separate repository and service.", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/hxx-video-api" },
  { id: "hxx-clipviet-live", owner: "opeclax-sandbox", repository: "hxx.clipviet.live", description: "Independent HXX / ClipViet Live website.", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/hxx.clipviet.live" },
  { id: "openxxx", owner: "opeclax-sandbox", repository: "OPENXXX", description: "Independent website and application.", category: "Web", repoUrl: "https://github.com/opeclax-sandbox/OPENXXX" },
  { id: "ai-bot", owner: "opeclax-sandbox", repository: "ai-bot", description: "Independent AI bot application.", category: "AI", repoUrl: "https://github.com/opeclax-sandbox/ai-bot" },
  { id: "kinostream", owner: "opeclax-sandbox", repository: "KinoStream", description: "Independent streaming website project (VITAMIN.LIVE direction).", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/KinoStream" },
  { id: "vtm-live", owner: "opeclax-sandbox", repository: "vtm.live", description: "Independent VTM Live website.", category: "Web", repoUrl: "https://github.com/opeclax-sandbox/vtm.live" },
  { id: "clipviet", owner: "opeclax-sandbox", repository: "clipviet", description: "Independent ClipViet website.", category: "Media", repoUrl: "https://github.com/opeclax-sandbox/clipviet" },
  { id: "clipviet-live", owner: "zskbot", repository: "clipviet.live", description: "Independent ClipViet Live website under the zskbot account.", category: "Media", repoUrl: "https://github.com/zskbot/clipviet.live" },
] as const;
