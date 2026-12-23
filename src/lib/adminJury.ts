import type { CandidateEvaluation, JudgeEvaluationSubmission } from '../types';

function asObject(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export interface ApplicationJuryJudge {
  judgeId: string;
  judgeName: string;
  judgeTitle?: string;
  score: number;
  maxScore: number;
  percentage: number;
  rating: number;
  decision: string;
  feedback: string;
  strengths?: string;
  recommendations?: string;
  evaluatedAt: string;
}

export interface ApplicationJurySummary {
  averageScore: number;
  maxScore: number;
  percentage: number;
  ratingsCount: number;
  shortlistCount: number;
  selectCount: number;
  judges: ApplicationJuryJudge[];
}

export function normalizeJurySubmissions(rows: unknown[]): JudgeEvaluationSubmission[] {
  const out: JudgeEvaluationSubmission[] = [];
  for (const raw of rows) {
    const row = asObject(raw);
    const sub = asObject(row?.submission);
    if (!sub || typeof sub.judgeId !== 'string' || typeof sub.judgeName !== 'string') continue;
    const evaluations = asObject(sub.evaluations);
    if (!evaluations) continue;
    out.push(sub as unknown as JudgeEvaluationSubmission);
  }
  return out;
}

export function summarizeApplicationJury(
  applicationId: string,
  submissions: JudgeEvaluationSubmission[]
): ApplicationJurySummary {
  let total = 0;
  let maxTotal = 0;
  let ratingsCount = 0;
  let shortlistCount = 0;
  let selectCount = 0;
  const judges: ApplicationJuryJudge[] = [];

  for (const sub of submissions) {
    const evalRaw = sub.evaluations?.[applicationId] as CandidateEvaluation | undefined;
    if (!evalRaw || typeof evalRaw.totalScore !== 'number') continue;
    const maxScore = evalRaw.maxTotalScore || 40;
    total += evalRaw.totalScore;
    maxTotal += maxScore;
    ratingsCount += 1;
    if (evalRaw.selectionStatus === 'shortlisted') shortlistCount += 1;
    if (evalRaw.selectionStatus === 'selected') selectCount += 1;
    judges.push({
      judgeId: sub.judgeId,
      judgeName: sub.judgeName,
      judgeTitle: sub.judgeTitle,
      score: evalRaw.totalScore,
      maxScore,
      percentage:
        evalRaw.percentage ??
        (maxScore > 0 ? Math.round((evalRaw.totalScore / maxScore) * 100) : 0),
      rating: evalRaw.rating,
      decision: evalRaw.selectionStatus,
      feedback: evalRaw.feedback ?? '',
      strengths: evalRaw.strengths,
      recommendations: evalRaw.recommendations,
      evaluatedAt: evalRaw.evaluatedAt ?? sub.updatedAt,
    });
  }

  const averageScore = ratingsCount ? Math.round((total / ratingsCount) * 10) / 10 : 0;
  const maxScore = ratingsCount ? maxTotal / ratingsCount : 40;
  return {
    averageScore,
    maxScore,
    percentage:
      ratingsCount && maxScore > 0 ? Math.round((averageScore / maxScore) * 100) : 0,
    ratingsCount,
    shortlistCount,
    selectCount,
    judges,
  };
}
