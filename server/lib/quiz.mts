export const QUIZ_ANSWERS = [1, 2, 2, 1, 1, 1, 1, 2, 1, 2] as const;

export function gradeQuiz(userAnswers: unknown): {
  valid: boolean;
  error?: string;
  answers: number[];
  correctCount: number;
  total: number;
  score: number;
} {
  if (!Array.isArray(userAnswers) || userAnswers.length !== QUIZ_ANSWERS.length) {
    return {
      valid: false,
      error: "請完成全部 10 題作答後再送出",
      answers: [],
      correctCount: 0,
      total: QUIZ_ANSWERS.length,
      score: 0,
    };
  }

  const parsed: number[] = [];
  let correctCount = 0;
  for (let i = 0; i < QUIZ_ANSWERS.length; i++) {
    const v = Number(userAnswers[i]);
    if (!Number.isInteger(v) || v < 0 || v > 3) {
      return {
        valid: false,
        error: `第 ${i + 1} 題作答格式無效`,
        answers: [],
        correctCount: 0,
        total: QUIZ_ANSWERS.length,
        score: 0,
      };
    }
    parsed.push(v);
    if (v === QUIZ_ANSWERS[i]) {
      correctCount++;
    }
  }

  const total = QUIZ_ANSWERS.length;
  const score = Math.round((correctCount / total) * 100);
  return { valid: true, answers: parsed, correctCount, total, score };
}
