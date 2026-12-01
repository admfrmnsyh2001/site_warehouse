export const SESSION_COOKIE = "gudang_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14;

type Session = { u: string; exp: number };

function secret() {
  return process.env.WAREHOUSE_SESSION_SECRET || "";
}

function bytesToBase64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function base64UrlToBytes(value: string) {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded.replaceAll("-", "+").replaceAll("_", "/"));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function hmacKey(usage: "sign" | "verify") {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

export async function createSession(username: string) {
  if (!secret()) throw new Error("Rahasia sesi belum diatur");
  const payload = bytesToBase64Url(
    new TextEncoder().encode(JSON.stringify({ u: username, exp: Date.now() + SESSION_MAX_AGE * 1000 } satisfies Session)),
  );
  const signature = await crypto.subtle.sign("HMAC", await hmacKey("sign"), new TextEncoder().encode(payload));
  return `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`;
}

export async function readSession(token: string | undefined | null) {
  if (!token || !secret()) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return null;
  const valid = await crypto.subtle.verify(
    "HMAC",
    await hmacKey("verify"),
    base64UrlToBytes(signature),
    new TextEncoder().encode(payload),
  );
  if (!valid) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payload))) as Session;
    if (!data || typeof data.u !== "string" || typeof data.exp !== "number" || data.exp < Date.now()) return null;
    return { username: data.u };
  } catch {
    return null;
  }
}
