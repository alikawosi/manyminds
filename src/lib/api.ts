import type { FileInfo, NoteText, Session } from "../../shared/types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly detail: { current?: NoteText; file?: FileInfo } = {}) {
    super(message);
  }
}

async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
    });
  } catch {
    throw new ApiError("You're offline.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong. Try again.", res.status, data);
  return data as T;
}

export const api = {
  session: () => call<Session>("/session"),
  files: () => call<FileInfo[]>("/files"),
  read: (ids: string[]) => call<NoteText[]>("/read", "POST", { ids }),
  update: (id: string, text: string, baseVersion: string) =>
    call<FileInfo>(`/notes/${encodeURIComponent(id)}`, "PUT", { text, baseVersion }),
  create: (folder: string, name: string, text: string) => call<FileInfo>("/notes", "POST", { folder, name, text }),
  signOut: (everywhere: boolean) => call(`/auth/signout${everywhere ? "?everywhere=1" : ""}`, "POST"),
};
