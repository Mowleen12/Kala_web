import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeJurySubmissions, summarizeApplicationJury } from './adminJury';

const raw = {
  submission_id: 'opp1_judge1',
  opportunity_id: 'opp1',
  judge_id: 'judge1',
  updated_at: '2026-12-20T10:00:00Z',
  submission: {
    id: 'opp1_judge1',
    opportunityId: 'opp1',
    opportunityTitle: 'Call',
    judgeId: 'judge1',
    judgeName: 'A. Rao',
    judgeTitle: 'Maestro',
    judgeAccessCode: 'JDG-X',
    isSubmitted: true,
    evaluations: {
      'app-1': {
        candidateId: 'app-1',
        candidateName: 'Gagan',
        totalScore: 34,
        maxTotalScore: 40,
        percentage: 85,
        rating: 5,
        selectionStatus: 'shortlisted',
        feedback: 'Excellent',
        evaluatedAt: '2026-12-20T09:00:00Z',
        scores: [],
      },
    },
    shortlistedCandidateIds: ['app-1'],
    topSelectedRemarks: [],
    updatedAt: '2026-12-20T10:00:00Z',
  },
};

test('normalizeJurySubmissions ignores malformed rows', () => {
  assert.equal(normalizeJurySubmissions([raw, null, { submission: 'nope' }]).length, 1);
});

test('summarizeApplicationJury aggregates judges for one application', () => {
  const subs = normalizeJurySubmissions([raw]);
  const s = summarizeApplicationJury('app-1', subs);
  assert.equal(s.ratingsCount, 1);
  assert.equal(s.averageScore, 34);
  assert.equal(s.maxScore, 40);
  assert.equal(s.percentage, 85);
  assert.equal(s.shortlistCount, 1);
  assert.equal(s.judges[0].judgeName, 'A. Rao');
  assert.equal(s.judges[0].decision, 'shortlisted');
});

test('summarizeApplicationJury returns empty summary for unrated application', () => {
  const s = summarizeApplicationJury('missing', normalizeJurySubmissions([raw]));
  assert.equal(s.ratingsCount, 0);
  assert.equal(s.averageScore, 0);
  assert.deepEqual(s.judges, []);
});
