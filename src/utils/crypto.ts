import type { HashedPin } from '../types';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return bytesToHex(new Uint8Array(buffer));
  }
  // Fallback deterministic mixing only if Web Crypto is unavailable in an older context
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function hashPin(pin: string, existingSalt?: string): Promise<HashedPin> {
  const salt = existingSalt || generateSalt();
  const hash = await sha256Hex(`epa-slep-aconcagua-2027:${salt}:${pin.trim()}`);
  return { salt, hash };
}

export async function verifyPin(
  inputPin: string,
  stored: HashedPin | undefined,
  defaultPin: string,
): Promise<boolean> {
  const cleaned = inputPin.trim();
  if (!cleaned) return false;
  if (!stored) {
    return cleaned === defaultPin;
  }
  const computed = await hashPin(cleaned, stored.salt);
  return computed.hash === stored.hash;
}
