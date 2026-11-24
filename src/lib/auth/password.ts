import { randomBytes, scryptSync, timingSafeEqual } from "crypto";

const KEY_LENGTH = 64;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;

export const DUMMY_PASSWORD_HASH = `9f3a6c1d8b4e2075a1c9d3e5f7024861:${"a".repeat(128)}`;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, KEY_LENGTH, SCRYPT_OPTIONS).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (typeof password !== "string" || password.length === 0 || password.length > 256) {
    return false;
  }

  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;

  if (
    !salt ||
    salt.length > 128 ||
    keyHex.length !== KEY_LENGTH * 2 ||
    !/^[0-9a-f]+$/i.test(keyHex)
  ) {
    return false;
  }

  const expectedBuffer = Buffer.from(keyHex, "hex");
  const actualBuffer = scryptSync(password, salt, KEY_LENGTH, SCRYPT_OPTIONS);
  if (actualBuffer.length !== expectedBuffer.length) return false;

  return timingSafeEqual(actualBuffer, expectedBuffer);
}
