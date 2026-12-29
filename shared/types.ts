/** One Markdown file in the vault. `version` changes whenever its content does. */
export interface FileInfo {
  id: string;
  /** Vault-relative path, e.g. `30-Projects/Harbour Cafe.md`. */
  path: string;
  modified: string;
  version: string;
}

export interface NoteText {
  id: string;
  text: string;
  version: string;
}

export interface Session {
  /** False until the Google settings are in place on the server. */
  configured: boolean;
  /** Settings the server still needs, by name. Never their values. */
  missing?: string[];
  signedIn: boolean;
  /** True when serving a local folder for development. */
  local: boolean;
  email?: string;
}

/** Folders the app may add notes to. Agents' folders and logs belong to the agents. */
export const CREATABLE_FOLDERS = [
  "00-Inbox",
  "10-Daily",
  "20-Areas",
  "30-Projects",
  "40-People",
  "50-Organisations",
  "60-Ideas",
  "70-Places",
  "80-Meetings",
  "85-Topics",
] as const;

/** Why a note name can't be used, or null if it's fine. These characters break file names or [[links]]. */
export function nameProblem(name: string): string | null {
  if (!name.trim()) return "Give the note a name.";
  if (name !== name.trim() || name.startsWith(".")) return "A name can't start with a dot or have spaces around it.";
  if (/[\\/:*?"<>|#^[\]\u0000-\u001f]/.test(name)) return 'A name can\'t contain any of \\ / : * ? " < > | # ^ [ ]';
  if (name.length > 120) return "Keep the name under 120 characters.";
  return null;
}
