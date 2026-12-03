import type { Config } from "@netlify/functions";
import { getDb, jsonResponse } from "../../server/lib/db.mts";

export default async (req: Request) => {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const db = getDb();
    const rosterRows = await db.sql<{ seat: string; name: string }>`
      SELECT seat, name FROM students ORDER BY seat ASC
    `;

    const resultRows = await db.sql<{
      seat: string;
      name: string;
      score: number;
      best_score: number;
      correct_count: number;
      total: number;
      user_answers: number[];
      attempts: number;
      submitted_at: string;
    }>`
      SELECT seat, name, score, best_score, correct_count, total, user_answers, attempts, submitted_at
      FROM quiz_results
    `;

    const results: Record<string, {
      seat: string;
      name: string;
      score: number;
      bestScore: number;
      correctCount: number;
      total: number;
      userAnswers: number[];
      attempts: number;
      timestamp: string;
    }> = {};

    for (const r of resultRows) {
      results[r.seat] = {
        seat: r.seat,
        name: r.name,
        score: r.score,
        bestScore: r.best_score,
        correctCount: r.correct_count,
        total: r.total,
        userAnswers: Array.isArray(r.user_answers) ? r.user_answers : [],
        attempts: r.attempts,
        timestamp: r.submitted_at,
      };
    }

    return jsonResponse({
      roster: rosterRows,
      results,
    });
  } catch (err) {
    console.error("GET /api/state error:", err);
    return jsonResponse({ error: "無法載入資料，請稍後再試" }, 500);
  }
};

export const config: Config = {
  path: "/api/state",
  method: "GET",
};
