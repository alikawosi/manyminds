import type { FileInfo, NoteText } from "../shared/types.js";
import { Conflict, Exists, NotFound, SignedOut, isNotePath, mapLimit, type Store } from "./store.js";

const API = "https://www.googleapis.com/drive/v3/files";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER = "application/vnd.google-apps.folder";
const NO_VAULT = "Google Drive can't find the vault folder. Check VAULT_FOLDER_ID, and that this account can open it.";
const FIELDS = "id,name,mimeType,modifiedTime,md5Checksum,parents";

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  md5Checksum?: string;
  parents?: string[];
}

interface Tree {
  files: Map<string, FileInfo>;
  /** Folder path to folder id. */
  folders: Map<string, string>;
}

/**
 * Reads and writes one folder of Google Drive.
 *
 * The Google permission covers the whole Drive, so every call that takes an id
 * first checks that the id is a note inside the vault folder.
 */
export class DriveStore implements Store {
  private tree?: Promise<Tree>;

  constructor(
    private rootId: string,
    private token: () => Promise<string>,
    private fetcher: typeof fetch = fetch,
  ) {}

  async list() {
    this.tree = this.walk();
    return [...(await this.tree).files.values()];
  }

  async read(ids: string[]) {
    const { files } = await this.getTree();
    const known = ids.filter((id) => files.has(id));
    const notes = await mapLimit(known, 12, async (id): Promise<NoteText | null> => {
      try {
        return { id, text: await this.text(id), version: files.get(id)!.version };
      } catch (e) {
        if (e instanceof NotFound) return null; // deleted since we listed it
        throw e;
      }
    });
    return notes.filter((n) => n !== null);
  }

  async update(id: string, text: string, baseVersion: string) {
    const known = (await this.getTree()).files.get(id);
    if (!known) throw new NotFound();
    // Ask Drive again: another agent may have written since we listed.
    const now = await this.json<DriveFile>(`${API}/${id}?fields=${FIELDS}`);
    if (now.md5Checksum !== baseVersion) {
      throw new Conflict({ id, text: await this.text(id), version: now.md5Checksum ?? "" });
    }
    const saved = await this.json<DriveFile>(`${UPLOAD}/${id}?uploadType=media&fields=${FIELDS}`, {
      method: "PATCH",
      headers: { "content-type": "text/markdown; charset=utf-8" },
      body: text,
    });
    return info(saved, known.path);
  }

  async create(folder: string, name: string, text: string) {
    const { files, folders } = await this.walk();
    const parent = folders.get(folder);
    if (!parent) throw new NotFound(`The vault has no ${folder} folder.`);
    const path = `${folder}/${name}.md`;
    const clash = [...files.values()].find((f) => f.path.toLowerCase() === path.toLowerCase());
    if (clash) throw new Exists(clash);

    const boundary = `brain-${crypto.randomUUID()}`;
    const meta = { name: `${name}.md`, parents: [parent], mimeType: "text/markdown" };
    const body = [
      `--${boundary}`,
      "Content-Type: application/json; charset=UTF-8",
      "",
      JSON.stringify(meta),
      `--${boundary}`,
      "Content-Type: text/markdown; charset=UTF-8",
      "",
      text,
      `--${boundary}--`,
      "",
    ].join("\r\n");
    const made = await this.json<DriveFile>(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, {
      method: "POST",
      headers: { "content-type": `multipart/related; boundary=${boundary}` },
      body,
    });
    return info(made, path);
  }

  private getTree() {
    return (this.tree ??= this.walk());
  }

  private async walk(): Promise<Tree> {
    const files = new Map<string, FileInfo>();
    const folders = new Map<string, string>();
    const pathOf = new Map([[this.rootId, ""]]);
    let level = [this.rootId];
    while (level.length) {
      const next: string[] = [];
      for (let i = 0; i < level.length; i += 40) {
        const parents = level.slice(i, i + 40).map((id) => `'${id}' in parents`).join(" or ");
        const found = await this.search(`(${parents}) and trashed = false`).catch((e) => {
          if (e instanceof NotFound && level[0] === this.rootId) throw new NotFound(NO_VAULT);
          throw e;
        });
        for (const f of found) {
          const parent = f.parents?.find((p) => pathOf.has(p));
          if (parent === undefined || f.name.startsWith(".") || pathOf.has(f.id)) continue;
          const path = pathOf.get(parent) ? `${pathOf.get(parent)}/${f.name}` : f.name;
          if (f.mimeType === FOLDER) {
            pathOf.set(f.id, path);
            folders.set(path, f.id);
            next.push(f.id);
          } else if (isNotePath(path) && f.md5Checksum) {
            files.set(f.id, info(f, path));
          }
        }
      }
      level = next;
    }
    return { files, folders };
  }

  private async search(q: string) {
    const found: DriveFile[] = [];
    let pageToken: string | undefined;
    do {
      const params = new URLSearchParams({ q, pageSize: "1000", fields: `nextPageToken,files(${FIELDS})` });
      if (pageToken) params.set("pageToken", pageToken);
      const page = await this.json<{ files: DriveFile[]; nextPageToken?: string }>(`${API}?${params}`);
      found.push(...page.files);
      pageToken = page.nextPageToken;
    } while (pageToken);
    return found;
  }

  private async text(id: string) {
    return (await this.call(`${API}/${id}?alt=media`)).text();
  }

  private async json<T>(url: string, init?: RequestInit): Promise<T> {
    return (await (await this.call(url, init)).json()) as T;
  }

  private async call(url: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${await this.token()}`);
    const retryable = !init.method; // only reads: repeating a write could make it twice
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetcher(url, { ...init, headers });
      if (res.ok) return res;
      const detail = await res.text();
      const busy = res.status === 429 || res.status >= 500 || (res.status === 403 && /rateLimit/i.test(detail));
      if (busy && retryable && attempt < 3) {
        await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
        continue;
      }
      if (res.status === 401) throw new SignedOut();
      if (res.status === 404) throw new NotFound();
      console.error("Drive request failed", res.status, detail.slice(0, 300));
      throw new Error(`Google Drive answered ${res.status}.`);
    }
  }
}

const info = (f: DriveFile, path: string): FileInfo => ({
  id: f.id,
  path,
  modified: f.modifiedTime,
  version: f.md5Checksum ?? "",
});
