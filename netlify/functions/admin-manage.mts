import type { Config, Context } from "@netlify/functions";
import {
  getAuthenticatedTeacher,
  getTeacherAccount,
  hashPassword,
  verifyPassword,
} from "../../server/lib/auth.mts";
import { getDb, jsonResponse } from "../../server/lib/db.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const teacher = await getAuthenticatedTeacher(req, context);
  if (!teacher) {
    return jsonResponse({ error: "未登入教師管理後台" }, 401);
  }

  try {
    const body = await req.json();
    const action = String(body?.action ?? "");
    const db = getDb();

    if (action === "change_password") {
      const oldPw = String(body?.oldPw ?? "").trim();
      const newPw = String(body?.newPw ?? "").trim();
      if (newPw.length < 4) {
        return jsonResponse({ error: "新密碼長度請至少設定 4 個字元！" }, 400);
      }
      const account = await getTeacherAccount();
      if (!verifyPassword(oldPw, account.passwordHash)) {
        return jsonResponse({ error: "目前密碼輸入錯誤，無法修改！" }, 400);
      }

      const updated = {
        id: account.id,
        passwordHash: hashPassword(newPw),
      };
      await db.sql`
        INSERT INTO settings (key, value, updated_at)
        VALUES (${"teacher_account"}, ${JSON.stringify(updated)}::jsonb, NOW())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
      `;
      return jsonResponse({ ok: true });
    }

    if (action === "clear_scores") {
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM quiz_results");
        await client.query("DELETE FROM quiz_attempts");
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      return jsonResponse({ ok: true });
    }

    if (action === "clear_usage") {
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM student_usage");
        await client.query("DELETE FROM activity_logs");
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      return jsonResponse({ ok: true });
    }

    if (action === "clear_student_usage") {
      const seat = String(body?.seat ?? "").trim();
      if (!seat) {
        return jsonResponse({ error: "缺少學生序號" }, 400);
      }
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM student_usage WHERE seat = $1", [seat]);
        await client.query("DELETE FROM activity_logs WHERE seat = $1", [seat]);
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      return jsonResponse({ ok: true });
    }

    if (action === "clear_student_score") {
      const seat = String(body?.seat ?? "").trim();
      if (!seat) {
        return jsonResponse({ error: "缺少學生序號" }, 400);
      }
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM quiz_results WHERE seat = $1", [seat]);
        await client.query("DELETE FROM quiz_attempts WHERE seat = $1", [seat]);
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      return jsonResponse({ ok: true });
    }

    if (action === "clear_student_all") {
      const seat = String(body?.seat ?? "").trim();
      if (!seat) {
        return jsonResponse({ error: "缺少學生序號" }, 400);
      }
      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("DELETE FROM quiz_results WHERE seat = $1", [seat]);
        await client.query("DELETE FROM quiz_attempts WHERE seat = $1", [seat]);
        await client.query("DELETE FROM student_usage WHERE seat = $1", [seat]);
        await client.query("DELETE FROM activity_logs WHERE seat = $1", [seat]);
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
      return jsonResponse({ ok: true });
    }

    if (action === "delete_activity_log") {
      const logId = Number(body?.logId);
      if (!Number.isInteger(logId) || logId <= 0) {
        return jsonResponse({ error: "無效的紀錄編號" }, 400);
      }
      await db.sql`DELETE FROM activity_logs WHERE id = ${logId}`;
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ error: "不支援的操作類型" }, 400);
  } catch (err) {
    console.error("POST /api/admin/manage error:", err);
    return jsonResponse({ error: "操作失敗，請稍後再試" }, 500);
  }
};

export const config: Config = {
  path: "/api/admin/manage",
  method: "POST",
};
