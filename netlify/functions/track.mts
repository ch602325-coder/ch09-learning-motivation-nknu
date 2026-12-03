import type { Config } from "@netlify/functions";
import { formatTaipeiTimestamp, getDb, jsonResponse } from "../../server/lib/db.mts";

const ALLOWED_EVENTS = new Set([
  "session_start",
  "view_switch",
  "section_view",
  "interaction",
  "heartbeat",
]);

const ALLOWED_SECTIONS = new Set([
  "sec-intro",
  "sec-1",
  "sec-2",
  "sec-3",
  "sec-4",
  "sec-glossary",
]);

const ALLOWED_VIEWS = new Set(["learn", "quiz", "student"]);

export default async (req: Request) => {
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const rawText = await req.text();
    if (!rawText) {
      return jsonResponse({ error: "Empty body" }, 400);
    }
    const body = JSON.parse(rawText);
    const seat = String(body?.seat ?? "").trim();
    const eventType = String(body?.eventType ?? "").trim();
    const eventLabel = String(body?.eventLabel ?? "").trim().slice(0, 200);
    const sectionId = body?.sectionId ? String(body.sectionId).trim() : null;
    const viewName = body?.viewName ? String(body.viewName).trim() : null;
    const rawDuration = Number(body?.durationSeconds ?? 0);
    const durationSeconds = Number.isFinite(rawDuration)
      ? Math.max(0, Math.min(120, Math.round(rawDuration)))
      : 0;

    if (!seat || !ALLOWED_EVENTS.has(eventType)) {
      return jsonResponse({ error: "Invalid tracking payload" }, 400);
    }

    const db = getDb();
    const studentRows = await db.sql<{ seat: string; name: string }>`
      SELECT seat, name FROM students WHERE seat = ${seat} LIMIT 1
    `;
    if (studentRows.length === 0) {
      return jsonResponse({ ok: false, error: "Unknown student" }, 404);
    }

    const student = studentRows[0];
    const nowTw = formatTaipeiTimestamp();
    const safeSection = sectionId && ALLOWED_SECTIONS.has(sectionId) ? sectionId : null;
    const safeView = viewName && ALLOWED_VIEWS.has(viewName) ? viewName : null;

    const visitIncrement = eventType === "session_start" ? 1 : 0;
    const interactionIncrement = eventType === "interaction" ? 1 : 0;
    const secondsIncrement = eventType === "heartbeat" ? durationSeconds : 0;

    const initialSections = safeSection ? JSON.stringify([safeSection]) : "[]";
    const initialViews = safeView ? JSON.stringify([safeView]) : "[]";

    await db.pool.query(
      `INSERT INTO student_usage (
         seat, visit_count, total_seconds, interaction_count,
         visited_sections, visited_views, first_active_at, last_active_at, updated_at
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $7, NOW())
       ON CONFLICT (seat) DO UPDATE SET
         visit_count = student_usage.visit_count + $2,
         total_seconds = student_usage.total_seconds + $3,
         interaction_count = student_usage.interaction_count + $4,
         visited_sections = CASE
           WHEN $8::text IS NULL OR student_usage.visited_sections ? $8::text THEN student_usage.visited_sections
           ELSE student_usage.visited_sections || to_jsonb($8::text)
         END,
         visited_views = CASE
           WHEN $9::text IS NULL OR student_usage.visited_views ? $9::text THEN student_usage.visited_views
           ELSE student_usage.visited_views || to_jsonb($9::text)
         END,
         first_active_at = COALESCE(student_usage.first_active_at, $7),
         last_active_at = $7,
         updated_at = NOW()`,
      [
        student.seat,
        visitIncrement,
        secondsIncrement,
        interactionIncrement,
        initialSections,
        initialViews,
        nowTw,
        safeSection,
        safeView,
      ]
    );

    if (eventType !== "heartbeat") {
      const label = eventLabel || eventType;
      const details = body?.details && typeof body.details === "object" ? body.details : null;
      await db.sql`
        INSERT INTO activity_logs (seat, student_name, event_type, event_label, details, created_at_tw)
        VALUES (${student.seat}, ${student.name}, ${eventType}, ${label}, ${details ? JSON.stringify(details) : null}::jsonb, ${nowTw})
      `;
    }

    return jsonResponse({ ok: true });
  } catch (err) {
    console.error("POST /api/track error:", err);
    return jsonResponse({ error: "Tracking error" }, 500);
  }
};

export const config: Config = {
  path: "/api/track",
  method: "POST",
};
