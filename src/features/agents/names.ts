const NAMES: Record<string, string> = { claude: "Claude", codex: "Codex", chatgpt: "ChatGPT", dots: "ChatGPT dots", muse: "Muse" };

export const agentName = (id: string) => NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1);
