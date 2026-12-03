import type { Config } from "@netlify/functions";
import { formatTaipeiTimestamp, getDb, jsonResponse } from "../../server/lib/db.mts";
import { gradeQuiz } from "../../server/lib/quiz.mts";

export default async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const body = await req.json();
    const seat = String(body?.seat ?? "").trim();
    if (!seat) {
      return jsonResponse({ error: "請選擇學生序號與姓名" }, 400);
    }

    const graded = gradeQuiz(body?.userAnswers);
    if (!graded.valid) {
      return jsonResponse({ error: graded.error }, 400);
    }

    const db = getDb();
    const studentRows = await db.sql<{ seat: string; name: string }>`
      SELECT seat, name FROM students WHERE seat = ${seat} LIMIT 1
    `;
    if (studentRows.length === 0) {
      return jsonResponse({ error: "找不到該名學生資料" }, 404);
    }

    const student = studentRows[0];
    const nowTw = formatTaipeiTimestamp();

    const client = await db.pool.connect();
    let attempts = 1;
    let bestScore = graded.score;
    try {
      await client.query("BEGIN");

      const upsertRes = await client.query(
        `INSERT INTO quiz_results (seat, name, score, best_score, correct_count, total, user_answers, attempts, submitted_at, updated_at)
         VALUES ($1, $2, $3, $3, $4, $5, $6::jsonb, 1, $7, NOW())
         ON CONFLICT (seat) DO UPDATE SET
           name = EXCLUDED.name,
           score = EXCLUDED.score,
           best_score = GREATEST(quiz_results.best_score, EXCLUDED.score),
           correct_count = EXCLUDED.correct_count,
           total = EXCLUDED.total,
           user_answers = EXCLUDED.user_answers,
           attempts = quiz_results.attempts + 1,
           submitted_at = EXCLUDED.submitted_at,
           updated_at = NOW()
         RETURNING attempts, best_score`,
        [
          student.seat,
          student.name,
          graded.score,
          graded.correctCount,
          graded.total,
          JSON.stringify(graded.answers),
          nowTw,
        ]
      );
      attempts = upsertRes.rows[0].attempts;
      bestScore = upsertRes.rows[0].best_score;

      await client.query(
        `INSERT INTO quiz_attempts (seat, name, score, correct_count, total, user_answers, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
        [
          student.seat,
          student.name,
          graded.score,
          graded.correctCount,
          graded.total,
          JSON.stringify(graded.answers),
          nowTw,
        ]
      );

      await client.query(
        `INSERT INTO student_usage (seat, visit_count, total_seconds, interaction_count, visited_sections, visited_views, first_active_at, last_active_at, updated_at)
         VALUES ($1, 1, 0, 0, '[]'::jsonb, '["quiz"]'::jsonb, $2, $2, NOW())
         ON CONFLICT (seat) DO UPDATE SET
           visited_views = CASE
             WHEN student_usage.visited_views ? 'quiz' THEN student_usage.visited_views
             ELSE student_usage.visited_views || '["quiz"]'::jsonb
           END,
           first_active_at = COALESCE(student_usage.first_active_at, EXCLUDED.first_active_at),
           last_active_at = EXCLUDED.last_active_at,
           updated_at = NOW()`,
        [student.seat, nowTw]
      );

      await client.query(
        `INSERT INTO activity_logs (seat, student_name, event_type, event_label, details, created_at_tw)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
        [
          student.seat,
          student.name,
          "quiz_submit",
          `完成隨堂測驗：${graded.score} 分（答對 ${graded.correctCount}/${graded.total} 題，第 ${attempts} 次作答）`,
          JSON.stringify({ score: graded.score, correctCount: graded.correctCount, total: graded.total, attempts }),
          nowTw,
        ]
      );

      await client.query("COMMIT");
    } catch (txErr) {
      await client.query("ROLLBACK");
      throw txErr;
    } finally {
      client.release();
    }

    return jsonResponse({
      record: {
        seat: student.seat,
        name: student.name,
        score: graded.score,
        bestScore,
        correctCount: graded.correctCount,
        total: graded.total,
        userAnswers: graded.answers,
        attempts,
        timestamp: nowTw,
      },
    });
  } catch (err) {
    console.error("POST /api/quiz/submit error:", err);
    return jsonResponse({ error: "提交測驗失敗，請稍後再試" }, 500);
  }
};

export const config: Config = {
  path: "/api/quiz/submit",
  method: "POST",
};
