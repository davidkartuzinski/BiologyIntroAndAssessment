/** Lesson API keys. Only a hash is stored, so a lost key cannot be shown again. */
import { createHash, randomBytes } from "node:crypto";

export const KEY_PREFIX = "lesson_";

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export function newKey() {
  const key = `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { key, hash: hashKey(key), hint: key.slice(-4) };
}

export function bearerKey(header: string | null): string | null {
  const match = /^Bearer (\S+)$/i.exec(header?.trim() ?? "");
  return match && match[1].startsWith(KEY_PREFIX) ? match[1] : null;
}
