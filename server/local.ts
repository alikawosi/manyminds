import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { FileInfo } from "../shared/types.js";
import { Conflict, Exists, NotFound, isNotePath, type Store } from "./store.js";

const md5 = (text: string) => createHash("md5").update(text).digest("hex");
const idOf = (path: string) => Buffer.from(path).toString("base64url");

/** A folder on this computer. Development and tests only; there is no sign-in. */
export class LocalStore implements Store {
  constructor(private root: string) {}

  async list() {
    const names = await readdir(this.root, { recursive: true });
    return Promise.all(names.map((n) => n.replaceAll("\\", "/")).filter(isNotePath).map((p) => this.info(p)));
  }

  async read(ids: string[]) {
    const files = new Map((await this.list()).map((f) => [f.id, f]));
    return Promise.all(
      ids
        .filter((id) => files.has(id))
        .map(async (id) => ({ id, text: await this.text(files.get(id)!.path), version: files.get(id)!.version })),
    );
  }

  async update(id: string, text: string, baseVersion: string) {
    const file = (await this.list()).find((f) => f.id === id);
    if (!file) throw new NotFound();
    if (file.version !== baseVersion) {
      throw new Conflict({ id, text: await this.text(file.path), version: file.version });
    }
    await writeFile(join(this.root, file.path), text);
    return this.info(file.path);
  }

  async create(folder: string, name: string, text: string) {
    const path = `${folder}/${name}.md`;
    const clash = (await this.list()).find((f) => f.path.toLowerCase() === path.toLowerCase());
    if (clash) throw new Exists(clash);
    await mkdir(dirname(join(this.root, path)), { recursive: true });
    await writeFile(join(this.root, path), text, { flag: "wx" });
    return this.info(path);
  }

  private text(path: string) {
    return readFile(join(this.root, path), "utf8");
  }

  private async info(path: string): Promise<FileInfo> {
    const [text, s] = await Promise.all([this.text(path), stat(join(this.root, path))]);
    return { id: idOf(path), path, modified: s.mtime.toISOString(), version: md5(text) };
  }
}
