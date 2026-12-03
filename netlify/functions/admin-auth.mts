import type { Config, Context } from "@netlify/functions";
import {
  clearSessionCookie,
  createSessionToken,
  getAuthenticatedTeacher,
  getTeacherAccount,
  setSessionCookie,
  verifyPassword,
} from "../../server/lib/auth.mts";
import { jsonResponse } from "../../server/lib/db.mts";

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const path = url.pathname;

  try {
    if (path === "/api/admin/me" && req.method === "GET") {
      const teacher = await getAuthenticatedTeacher(req, context);
      if (!teacher) {
        return jsonResponse({ authenticated: false });
      }
      return jsonResponse({ authenticated: true, id: teacher.id });
    }

    if (path === "/api/admin/login" && req.method === "POST") {
      const body = await req.json();
      const inputId = String(body?.id ?? "").trim();
      const inputPw = String(body?.pw ?? "").trim();

      const account = await getTeacherAccount();
      if (inputId !== account.id || !verifyPassword(inputPw, account.passwordHash)) {
        return jsonResponse({ error: "教師帳號或密碼錯誤，請重新確認！" }, 401);
      }

      const token = await createSessionToken(account.id);
      setSessionCookie(context, req, token);
      return jsonResponse({ authenticated: true, id: account.id });
    }

    if (path === "/api/admin/logout" && req.method === "POST") {
      clearSessionCookie(context);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "Method not allowed" }, 405);
  } catch (err) {
    console.error("Admin auth error:", err);
    return jsonResponse({ error: "驗證服務發生錯誤" }, 500);
  }
};

export const config: Config = {
  path: ["/api/admin/login", "/api/admin/logout", "/api/admin/me"],
  method: ["GET", "POST"],
};
