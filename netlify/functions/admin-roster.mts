import type { Config, Context } from "@netlify/functions";
import { getAuthenticatedTeacher } from "../../server/lib/auth.mts";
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

    if (action === "single_add") {
      const seat = String(body?.seat ?? "").trim();
      const name = String(body?.name ?? "").trim();
      if (!seat || !name) {
        return jsonResponse({ error: "請填寫完整的學生序號與姓名！" }, 400);
      }

      await db.sql`
        INSERT INTO students (seat, name)
        VALUES (${seat}, ${name})
        ON CONFLICT (seat) DO UPDATE SET name = EXCLUDED.name
      `;
    } else if (action === "remove") {
      const seat = String(body?.seat ?? "").trim();
      if (!seat) {
        return jsonResponse({ error: "缺少學生序號" }, 400);
      }
      await db.sql`DELETE FROM students WHERE seat = ${seat}`;
    } else if (action === "import") {
      const mode = body?.mode === "replace" ? "replace" : "append";
      const students = Array.isArray(body?.students) ? body.students : [];
      const cleaned: { seat: string; name: string }[] = [];
      const seen = new Set<string>();

      for (const s of students) {
        const seat = String(s?.seat ?? "").trim();
        const name = String(s?.name ?? "").trim();
        if (seat && name && !seen.has(seat)) {
          seen.add(seat);
          cleaned.push({ seat, name });
        }
      }

      if (cleaned.length === 0) {
        return jsonResponse({ error: "名單不可為空" }, 400);
      }

      const client = await db.pool.connect();
      try {
        await client.query("BEGIN");
        if (mode === "replace") {
          const seats = cleaned.map((s) => s.seat);
          await client.query(`DELETE FROM students WHERE NOT (seat = ANY($1::text[]))`, [seats]);
        }
        for (const s of cleaned) {
          await client.query(
            `INSERT INTO students (seat, name)
             VALUES ($1, $2)
             ON CONFLICT (seat) DO UPDATE SET name = EXCLUDED.name`,
            [s.seat, s.name]
          );
        }
        await client.query("COMMIT");
      } catch (txErr) {
        await client.query("ROLLBACK");
        throw txErr;
      } finally {
        client.release();
      }
    } else {
      return jsonResponse({ error: "不支援的操作類型" }, 400);
    }

    const roster = await db.sql<{ seat: string; name: string }>`
      SELECT seat, name FROM students ORDER BY seat ASC
    `;
    return jsonResponse({ ok: true, roster });
  } catch (err) {
    console.error("POST /api/admin/roster error:", err);
    return jsonResponse({ error: "更新名單失敗" }, 500);
  }
};

export const config: Config = {
  path: "/api/admin/roster",
  method: "POST",
};
