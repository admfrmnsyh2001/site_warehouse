import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { fail } from "@/lib/http";
import { verifyPassword } from "@/lib/password";
import { createSession, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
    const username = typeof body?.username === "string" ? body.username.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const row = getDb()
      .prepare("SELECT username, password_hash, password_salt FROM users WHERE username = ? COLLATE NOCASE")
      .get(username) as { username: string; password_hash: string; password_salt: string } | undefined;
    if (!row || !verifyPassword(password, row.password_salt, row.password_hash)) {
      return NextResponse.json({ error: "Nama pengguna atau kata sandi salah." }, { status: 401 });
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, await createSession(row.username), {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return response;
  } catch (error) {
    return fail(error);
  }
}
