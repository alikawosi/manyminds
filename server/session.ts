import { createHash } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import type { Tokens } from "./google.js";

/** Sign in again after this long, even on a device in daily use. */
export const SESSION_DAYS = 60;

export interface SessionData extends Tokens {
  email: string;
  refreshToken: string;
  started: number;
}

/**
 * Sessions live in an encrypted cookie, so there is no database of sign-ins to
 * look after or leak. The browser can't read or change what's inside.
 */
const key = (secret: string, purpose: string) => createHash("sha256").update(`${purpose}:${secret}`).digest();

export async function seal(data: object, secret: string, purpose: string, seconds: number) {
  return new EncryptJWT({ data })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setExpirationTime(Math.floor(Date.now() / 1000) + seconds)
    .encrypt(key(secret, purpose));
}

export async function unseal<T>(value: string | undefined, secret: string, purpose: string): Promise<T | null> {
  if (!value || !secret) return null;
  try {
    return (await jwtDecrypt(value, key(secret, purpose))).payload.data as T;
  } catch {
    return null;
  }
}

export const secondsLeft = (s: SessionData) =>
  Math.floor((s.started + SESSION_DAYS * 86_400_000 - Date.now()) / 1000);
