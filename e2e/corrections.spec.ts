import { test, expect } from './support/test';
import { UNIVERSITY_ID } from './support/auth';

/**
 * Pricing v3 corrections: 1 correction = one student's whole test. The super admin card shows the mode's
 * per-test limits, the Licensed balance and each test, and resets with an audited reason. Provas uses
 * "Corrigir prova" (whole test, up to 3 requests); a suggestion appears only after "Li a resposta inteira".
 */

const OVERVIEW = {
  pricingMode: 'Licensed',
  limits: { perDay: 3, total: 7 },
  balance: { contractId: 3, included: 14400, topUps: 100, used: 120, left: 14380 },
  quizzes: [
    { source: 'moodle', quizKey: 'course:14/quiz:55', courseId: 14, courseName: 'Cálculo I', quizRef: '55', tests: 40,
      unitsUsed: 40, testsAtLimit: 1, lastAnalysedAt: '2026-12-18T12:00:00Z' },
  ],
};

const TESTS = {
  pricingMode: 'Licensed',
  limits: { perDay: 3, total: 7 },
  balance: OVERVIEW.balance,
  tests: [
    { attemptKey: 'attempt:901', student: 'Ana Teste', analysesToday: 3, analysesTotal: 3, unitConsumed: true,
      lastAnalysedAt: '2026-12-18T12:00:00Z', availableAt: '2026-12-19T09:00:00Z', atLimit: true, resetCount: 0, lastResetAt: null },
    { attemptKey: 'attempt:902', student: 'Bruno Teste', analysesToday: 1, analysesTotal: 1, unitConsumed: true,
      lastAnalysedAt: '2026-12-18T12:00:00Z', availableAt: null, atLimit: false, resetCount: 0, lastResetAt: null },
  ],
};

test.describe('Correções (super admin)', () => {
  test('shows limits, balance and tests; a reset needs a reason and sends it', async ({ page, as, api }) => {
    api.get('/api/universities/:id/grading-mode', { universityId: UNIVERSITY_ID, institutionType: 'university', gradingMode: 'feedback', educationInstitution: true });
    api.get('/api/universities/:id/corrections', OVERVIEW);
    api.get('/api/universities/:id/corrections/tests', TESTS);
    api.post('/api/universities/:id/corrections/reset', { reset: 1 });
    await as('super_admin');
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=grading`);

    await expect(page.getByText('Até 3 análises por dia e 7 no total')).toBeVisible();
    await expect(page.getByText('14.380 restantes de 14.500 (120 usadas)')).toBeVisible();
    await page.getByRole('button', { name: 'Cálculo I' }).click();
    await expect(page.getByRole('cell', { name: 'Ana Teste', exact: true })).toBeVisible();
    expect(api.callsTo('GET', '/api/universities/:id/corrections/tests')[0].query).toMatchObject({
      source: 'moodle', quizKey: 'course:14/quiz:55',
    });

    await page.getByRole('cell', { name: 'Ana Teste', exact: true }).locator('..').getByRole('button', { name: 'Zerar', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Ana Teste');
    const confirm = dialog.getByRole('button', { name: 'Zerar', exact: true });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/Motivo/).fill('Professor mudou o gabarito');
    await confirm.click();
    await expect.poll(() => api.callsTo('POST', '/api/universities/:id/corrections/reset').length).toBe(1);
    expect(api.callsTo('POST', '/api/universities/:id/corrections/reset')[0].body).toEqual({
      source: 'moodle', quizKey: 'course:14/quiz:55', attemptKey: 'attempt:901', reason: 'Professor mudou o gabarito',
    });
  });

  test('per-student mode shows its own limits and no balance', async ({ page, as, api }) => {
    api.get('/api/universities/:id/grading-mode', { universityId: UNIVERSITY_ID, institutionType: 'university', gradingMode: 'feedback', educationInstitution: true });
    api.get('/api/universities/:id/corrections', { pricingMode: 'PerStudentUnlimited', limits: { perDay: 6, total: 15 }, balance: null, quizzes: [] });
    await as('super_admin');
    await page.goto(`/universities/${UNIVERSITY_ID}/edit?section=grading`);
    await expect(page.getByText('Limite por prova (Por aluno, sem limite)')).toBeVisible();
    await expect(page.getByText('Até 6 análises por dia e 15 no total')).toBeVisible();
    await expect(page.getByText(/Sem saldo de correções/)).toBeVisible();
    await expect(page.getByText('Nenhuma prova foi corrigida com IA ainda.')).toBeVisible();
  });
});

// ---- Provas: "Corrigir prova" ----

const EXAM_ID = 40;
const ATTEMPT_ID = 401;
const integrity = { leftPage: 0, leftPageSeconds: 0, paste: 0, pastedChars: 0, copyBlocked: 0, keylessInput: 0,
  fullscreenExit: 0, aiExtension: 0, concurrentSession: 0, resumed: 0 };

const EXAM = {
  id: EXAM_ID, courseId: 14, moduleId: null, moduleName: null, title: 'Prova 1', isVisible: true, availabilityMode: 'schedule',
  isOpen: false, opensAt: '2026-12-01T10:00:00Z', closesAt: '2026-12-01T12:00:00Z', timeLimitMinutes: null, maxAttempts: 1,
  questionCount: 2, totalPoints: 5, hasOpenQuestions: true, attemptCount: 1, submittedCount: 1, status: 'closed', locked: true,
  approvedCount: 0, releasedCount: 0, canSendToBank: false, createdAt: '2026-11-30T10:00:00Z', updatedAt: '2026-11-30T10:00:00Z',
  assistantMode: 'feedback', instructions: null, shuffleQuestions: false, shuffleOptions: false,
  questions: [
    { id: 1, position: 1, type: 'open', text: 'Explique a derivada.', points: 3, options: null, correctOptionIndex: null, expectedAnswer: 'Taxa de variação.' },
    { id: 2, position: 2, type: 'open', text: 'Explique a integral.', points: 2, options: null, correctOptionIndex: null, expectedAnswer: 'Área.' },
  ],
};

const SUMMARY = {
  id: ATTEMPT_ID, studentId: 7, studentName: 'Ana Teste', matricula: 'E2E001', attemptNumber: 1, status: 'submitted',
  startedAt: '2026-12-01T10:00:00Z', submittedAt: '2026-12-01T11:00:00Z', deadlineAt: null, autoScore: 0, autoMaxScore: 0,
  hasOpenQuestions: true, integrity, flagged: false, reviewStatus: 'pending', reviewedCount: 0, questionCount: 2,
  finalScore: null, maxScore: 5, approvedAt: null, releasedAt: null, openAppeals: 0,
};

function answer(text: string, extra: Record<string, unknown> = {}) {
  return {
    answerId: 1, selectedOptionIndex: null, textAnswer: text, answeredAt: '2026-12-01T10:30:00Z', isCorrect: null,
    autoPoints: null, reviewedPoints: null, reviewerComment: null, reviewedAt: null, reviewedByName: null,
    aiDraft: null, aiDraftAt: null, aiDraftCount: 0, aiDraftsLeft: 3, readRequired: true, readByMe: false,
    suggestedPoints: null, suggestionDecision: null, ...extra,
  };
}

const DRAFT = { summary: 'Fala da taxa de variação.', covered: ['taxa'], missing: ['limite'], feedback: 'Cite o limite.',
  suggested_verdict: null, suggested_points: null, mode: 'feedback' };

function review(drafted: boolean) {
  return {
    ...SUMMARY, examId: EXAM_ID, examTitle: 'Prova 1', reviewerComment: null, approvedByName: null, releasedByName: null,
    currentScore: 0, events: [], assistantRequestsUsed: drafted ? 1 : 0,
    questions: EXAM.questions.map((q) => ({
      questionId: q.id, position: q.position, type: q.type, text: q.text, points: q.points, options: null,
      correctOptionIndex: null, expectedAnswer: q.expectedAnswer,
      // Question 1 was read by this reviewer: its draft comes back; question 2 stays hidden until read.
      answer: q.id === 1
        ? answer('A derivada é a taxa de variação.', drafted ? { aiDraft: DRAFT, aiDraftCount: 1, aiDraftsLeft: 2, readByMe: true } : { readByMe: true })
        : answer('A integral é a área.', drafted ? { aiDraftCount: 1, aiDraftsLeft: 2 } : {}),
    })),
  };
}

test.describe('Provas: Corrigir prova', () => {
  test('one request for the whole test; drafts show only on answers this reviewer read', async ({ page, as, api }) => {
    let drafted = false;
    await as('professor'); // installs the default world; the handlers below win
    api.get(`/api/exams/${EXAM_ID}`, EXAM);
    api.get(`/api/exams/${EXAM_ID}/attempts`, [SUMMARY]);
    api.get(`/api/exams/${EXAM_ID}/appeals`, []);
    api.get(`/api/exams/${EXAM_ID}/attempts/${ATTEMPT_ID}/review`, () => review(drafted));
    api.on('POST', /\/exams\/40\/attempts\/401\/ai-correction$/, () => {
      drafted = true;
      return { requests_used: 1, requests_left: 2, max_open_questions: 10, over_question_limit: 0, failed: 0,
        answers: [{ question_id: 1, status: 'drafted', read_required: false }, { question_id: 2, status: 'drafted', read_required: true }] };
    }, 'ai');
    await page.goto(`/provas/${EXAM_ID}/revisao?attempt=${ATTEMPT_ID}`);

    await expect(page.getByText('0 de 3 correções do assistente usadas nesta prova')).toBeVisible();
    await page.getByRole('button', { name: 'Corrigir prova' }).click();
    await expect(page.getByText('1 de 3 correções do assistente usadas nesta prova')).toBeVisible();
    await expect(page.getByText('Fala da taxa de variação.')).toBeVisible();
    await expect(page.getByText(/Cada sugestão aparece depois que você marcar/)).toBeVisible();
    expect(api.callsTo('POST', /ai-correction$/)).toHaveLength(1);
    // The per-answer route is gone: nothing asks the assistant one answer at a time.
    expect(api.callsTo('POST', /ai-draft$/)).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Corrigir de novo' })).toBeEnabled();
  });

  test('the button follows the server count, so a reset opens it again', async ({ page, as, api }) => {
    let used = 3;
    await as('professor');
    api.get(`/api/exams/${EXAM_ID}`, EXAM);
    api.get(`/api/exams/${EXAM_ID}/attempts`, [SUMMARY]);
    api.get(`/api/exams/${EXAM_ID}/appeals`, []);
    // The answers were drafted 3 times in all; only the server knows about the reset.
    api.get(`/api/exams/${EXAM_ID}/attempts/${ATTEMPT_ID}/review`, () => {
      const r = review(true);
      return { ...r, assistantRequestsUsed: used, questions: r.questions.map((q) => ({ ...q, answer: { ...q.answer, aiDraftCount: 3, aiDraftsLeft: 0 } })) };
    });
    await page.goto(`/provas/${EXAM_ID}/revisao?attempt=${ATTEMPT_ID}`);
    await expect(page.getByText('3 de 3 correções do assistente usadas nesta prova')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Corrigir de novo' })).toBeDisabled();
    used = 0;
    await page.reload();
    await expect(page.getByText('0 de 3 correções do assistente usadas nesta prova')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Corrigir prova' })).toBeEnabled();
  });

  test('the limit and an empty balance are explained', async ({ page, as, api }) => {
    await as('professor');
    api.get(`/api/exams/${EXAM_ID}`, EXAM);
    api.get(`/api/exams/${EXAM_ID}/attempts`, [SUMMARY]);
    api.get(`/api/exams/${EXAM_ID}/appeals`, []);
    api.get(`/api/exams/${EXAM_ID}/attempts/${ATTEMPT_ID}/review`, () => review(false));
    api.on('POST', /\/exams\/40\/attempts\/401\/ai-correction$/, {
      status: 429,
      json: { detail: { code: 'correction_allowance_exhausted', message: 'As correções do contrato acabaram. Para corrigir provas novas, fale com a Tutoria para adicionar correções.' } },
    }, 'ai');
    await page.goto(`/provas/${EXAM_ID}/revisao?attempt=${ATTEMPT_ID}`);
    await page.getByRole('button', { name: 'Corrigir prova' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'As correções do contrato acabaram' })).toBeVisible();
  });
});
