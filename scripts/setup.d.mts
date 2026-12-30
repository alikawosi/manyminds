export function cleanPath(text: string, options?: { home?: string; windows?: boolean }): string;
export function findDrives(options?: { home?: string; platform?: string }): string[];
export function isVault(dir: string): boolean;
export function readGoogleClient(text: string): { id: string; secret: string; project: string; redirects: string[] };
export function driveFolderId(text: string): string;
export function withEnvLine(text: string, name: string, value: string): string;
export function messageFor(agent: string, where: string): string;
export function connectAgent(agent: "claude" | "codex", vault: string, options?: { home?: string; copy?: boolean }): string[];
