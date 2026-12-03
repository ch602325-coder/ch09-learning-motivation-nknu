-- CH09 學習動機｜教育心理學數位學習平台 資料庫結構與初始名單

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS students (
  seat TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_results (
  seat TEXT PRIMARY KEY REFERENCES students(seat) ON DELETE CASCADE,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  best_score INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 10,
  user_answers JSONB NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 1,
  submitted_at TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id SERIAL PRIMARY KEY,
  seat TEXT NOT NULL REFERENCES students(seat) ON DELETE CASCADE,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  total INTEGER NOT NULL DEFAULT 10,
  user_answers JSONB NOT NULL,
  submitted_at TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_usage (
  seat TEXT PRIMARY KEY REFERENCES students(seat) ON DELETE CASCADE,
  visit_count INTEGER NOT NULL DEFAULT 0,
  total_seconds INTEGER NOT NULL DEFAULT 0,
  interaction_count INTEGER NOT NULL DEFAULT 0,
  visited_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
  visited_views JSONB NOT NULL DEFAULT '[]'::jsonb,
  first_active_at TEXT,
  last_active_at TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id SERIAL PRIMARY KEY,
  seat TEXT NOT NULL REFERENCES students(seat) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_label TEXT NOT NULL,
  details JSONB,
  created_at_tw TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_logs_seat_created ON activity_logs (seat, id DESC);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created ON activity_logs (id DESC);
CREATE INDEX IF NOT EXISTS idx_quiz_attempts_seat_created ON quiz_attempts (seat, id DESC);

-- 初始學生名單：陳慈怡、王芊文、陳姵綺、方金雅
INSERT INTO students (seat, name) VALUES
  ('11', '陳慈怡'),
  ('12', '王芊文'),
  ('13', '陳姵綺'),
  ('14', '方金雅')
ON CONFLICT (seat) DO NOTHING;

-- 初始教師帳號（帳號：pair，密碼經 scrypt 加鹽雜湊）
INSERT INTO settings (key, value) VALUES
  ('teacher_account', '{"id":"pair","passwordHash":"ch09nknupair2026:654d4b66beb4ea94539890a1b13149c696e2551b53271ba1ab87fc41d9551d0a"}'::jsonb)
ON CONFLICT (key) DO NOTHING;
