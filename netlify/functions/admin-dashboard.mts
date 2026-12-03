import type { Config, Context } from "@netlify/functions";
import { getAuthenticatedTeacher } from "../../server/lib/auth.mts";
import { getDb, jsonResponse } from "../../server/lib/db.mts";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const teacher = await getAuthenticatedTeacher(req, context);
  if (!teacher) {
    return jsonResponse({ error: "未登入教師管理後台" }, 401);
  }

  try {
    const db = getDb();

    const [rosterRows, resultRows, usageRows, attemptRows, logRows] = await Promise.all([
      db.sql<{ seat: string; name: string }>`
        SELECT seat, name FROM students ORDER BY seat ASC
      `,
      db.sql<{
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
      `,
      db.sql<{
        seat: string;
        visit_count: number;
        total_seconds: number;
        interaction_count: number;
        visited_sections: string[];
        visited_views: string[];
        first_active_at: string | null;
        last_active_at: string | null;
      }>`
        SELECT seat, visit_count, total_seconds, interaction_count,
               visited_sections, visited_views, first_active_at, last_active_at
        FROM student_usage
      `,
      db.sql<{
        id: number;
        seat: string;
        name: string;
        score: number;
        correct_count: number;
        total: number;
        submitted_at: string;
      }>`
        SELECT id, seat, name, score, correct_count, total, submitted_at
        FROM quiz_attempts
        ORDER BY id DESC
        LIMIT 200
      `,
      db.sql<{
        id: number;
        seat: string;
        student_name: string;
        event_type: string;
        event_label: string;
        details: unknown;
        created_at_tw: string;
      }>`
        SELECT id, seat, student_name, event_type, event_label, details, created_at_tw
        FROM activity_logs
        ORDER BY id DESC
        LIMIT 300
      `,
    ]);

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

    const usageBySeat: Record<string, {
      visitCount: number;
      totalSeconds: number;
      interactionCount: number;
      visitedSections: string[];
      visitedViews: string[];
      firstActiveAt: string | null;
      lastActiveAt: string | null;
    }> = {};
    for (const u of usageRows) {
      usageBySeat[u.seat] = {
        visitCount: u.visit_count,
        totalSeconds: u.total_seconds,
        interactionCount: u.interaction_count,
        visitedSections: Array.isArray(u.visited_sections) ? u.visited_sections : [],
        visitedViews: Array.isArray(u.visited_views) ? u.visited_views : [],
        firstActiveAt: u.first_active_at,
        lastActiveAt: u.last_active_at,
      };
    }

    return jsonResponse({
      teacherId: teacher.id,
      roster: rosterRows,
      results,
      usageBySeat,
      quizAttempts: attemptRows.map((a) => ({
        id: a.id,
        seat: a.seat,
        name: a.name,
        score: a.score,
        correctCount: a.correct_count,
        total: a.total,
        timestamp: a.submitted_at,
      })),
      activityLogs: logRows.map((l) => ({
        id: l.id,
        seat: l.seat,
        name: l.student_name,
        eventType: l.event_type,
        eventLabel: l.event_label,
        details: l.details,
        timestamp: l.created_at_tw,
      })),
    });
  } catch (err) {
    console.error("GET /api/admin/dashboard error:", err);
    return jsonResponse({ error: "載入後台資料失敗" }, 500);
  }
};

export const config: Config = {
  path: "/api/admin/dashboard",
  method: "GET",
};
