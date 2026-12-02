import { constantTimeEqual } from "./google-oidc-core.mjs";

export const PIN_REGEX = /^\d{4}$/;
export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCK_DURATION_MS = 5 * 60 * 1000;
export const KIOSK_IDLE_LOCK_MS = 3 * 60 * 1000;
const PBKDF2_ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export function isValidPin(value: unknown): value is string {
  return typeof value === "string" && PIN_REGEX.test(value);
}

export async function hashPin(pin: string, existingSaltHex?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSaltHex ? hexToBytes(existingSaltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: saltBytes as BufferSource,
      iterations: PBKDF2_ITERATIONS,
    },
    keyMaterial,
    256,
  );
  return {
    hash: bytesToHex(new Uint8Array(derived)),
    salt: existingSaltHex ?? bytesToHex(saltBytes),
  };
}

export async function verifyPin(pin: string, expectedHashHex: string, saltHex: string): Promise<boolean> {
  if (!isValidPin(pin) || !expectedHashHex || !saltHex) return false;
  const { hash } = await hashPin(pin, saltHex);
  return constantTimeEqual(hash, expectedHashHex);
}
