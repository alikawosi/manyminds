import type { FileInfo, NoteText } from "../shared/types.js";

/** Where the vault lives. Add another backend by implementing this. */
export interface Store {
  list(): Promise<FileInfo[]>;
  read(ids: string[]): Promise<NoteText[]>;
  /** Fails with `Conflict` if the note is no longer at `baseVersion`. */
  update(id: string, text: string, baseVersion: string): Promise<FileInfo>;
  /** Fails with `Exists` if the folder already has a note with this name. */
  create(folder: string, name: string, text: string): Promise<FileInfo>;
}

export class Conflict extends Error {
  constructor(public current: NoteText) {
    super("The note changed since you opened it.");
  }
}
export class Exists extends Error {
  constructor(public file: FileInfo) {
    super("A note with this name already exists.");
  }
}
export class NotFound extends Error {}
/** Google no longer accepts this sign-in. */
export class SignedOut extends Error {}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]!);
      }
    }),
  );
  return out;
}

export const isNotePath = (path: string) =>
  path.endsWith(".md") && !path.split("/").some((part) => part.startsWith("."));
