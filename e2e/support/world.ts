import { formField, type MockApi } from './mock-api';
import { UNIVERSITY_ID, meResponse, type TestUser } from './auth';
import { CATALOG, simulate, type SimInput } from './pricing-engine';

/**
 * A small, fictional institution held in memory. Handlers registered by `installWorld`
 * read and mutate it, so a test can create something through the UI and see it listed.
 * All people and names here are invented.
 */

const NOW = '2026-12-01T12:00:00Z';

export interface World {
  university: any;
  courses: any[];
  modules: any[];
  students: any[];
  professors: any[];
  tokens: any[];
  files: any[];
  assignments: any[];
  exams: any[];
  events: any[];
  quizzes: any[];
  /** Items of the corrections inbox (exam attempts to review, appeals). */
  corrections: any[];
  /** Contracts of the institution ("Contrato e preço") and Calculadora simulations. */
  contracts: any[];
  simulations: any[];
  nextId: number;
}

/** Institutions and courses page like the API: `search` on name/code, never more than 100 per page. */
export function searchPage(items: any[], query: Record<string, string>) {
  const term = (query.search ?? '').toLowerCase();
  const found = items.filter((i) => !term || `${i.name} ${i.code ?? ''}`.toLowerCase().includes(term));
  return paginate(found, { ...query, size: String(Math.min(100, Number(query.size || 10))) });
}

function paginate<T>(items: T[], query: Record<string, string>) {
  const page = Number(query.page || 1);
  const size = Number(query.size || query.pageSize || query.limit || 20);
  const start = (page - 1) * size;
  return {
    items: items.slice(start, start + size),
    total: items.length,
    page,
    size,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

export function createWorld(): World {
  const university = {
    id: UNIVERSITY_ID,
    name: 'Uniteste',
    code: 'UNITESTE',
    description: 'Instituição fictícia para testes',
    city: 'Fortaleza',
    state: 'CE',
    country: 'BR',
    subscriptionTier: 3,
    isEnterprise: true,
    hasAssignments: true,
    hasAIQuizzes: true,
    hasTutorChat: true,
    hasExams: true,
    dailyChatMessageLimit: 75,
    pricingMode: 'PerStudentUnlimited',
    hasContract: false,
    institutionType: 'university',
    gradingMode: 'feedback',
    maxCourses: 20,
    maxModules: 80,
    maxStudents: 7000,
    createdAt: NOW,
    updatedAt: NOW,
    coursesCount: 2,
    professorsCount: 1,
    studentsCount: 3,
    majors: [{ id: 1, universityId: UNIVERSITY_ID, name: 'Administração' }],
  };

  const courses = [
    {
      id: 14,
      name: 'Cálculo I',
      code: 'CALC1',
      description: 'Limites, derivadas e integrais',
      universityId: UNIVERSITY_ID,
      universityName: 'Uniteste',
      externalCourseId: null,
      durationMonths: 6,
      deactivatedAt: null,
      enableEnem: false,
      majors: [],
      assistantInstructions: 'Explique passo a passo, com exemplos.',
      createdAt: NOW,
      updatedAt: NOW,
      modulesCount: 2,
      professorsCount: 1,
      studentsCount: 3,
    },
    {
      id: 15,
      name: 'Introdução à Programação',
      code: 'PROG1',
      description: 'Lógica e algoritmos',
      universityId: UNIVERSITY_ID,
      universityName: 'Uniteste',
      externalCourseId: null,
      durationMonths: 6,
      deactivatedAt: null,
      enableEnem: false,
      majors: [],
      createdAt: NOW,
      updatedAt: NOW,
      modulesCount: 1,
      professorsCount: 1,
      studentsCount: 0,
    },
  ];

  const modules = [
    { id: 31, name: 'Limites', code: 'LIM', description: 'Noção de limite', systemPrompt: 'Explique com exemplos.', semester: 1, year: 2027, courseId: 14, courseName: 'Cálculo I', universityId: UNIVERSITY_ID, tutorLanguage: 'pt-br', courseType: 'MathLogic', createdAt: NOW, updatedAt: NOW, filesCount: 1, tokensCount: 1, position: 0 },
    { id: 32, name: 'Derivadas', code: 'DER', description: 'Regras de derivação', systemPrompt: '', semester: 1, year: 2027, courseId: 14, courseName: 'Cálculo I', universityId: UNIVERSITY_ID, tutorLanguage: 'pt-br', courseType: 'MathLogic', createdAt: NOW, updatedAt: NOW, filesCount: 0, tokensCount: 0, position: 1 },
    { id: 33, name: 'Variáveis e tipos', code: 'VAR', description: '', systemPrompt: '', semester: 1, year: 2027, courseId: 15, courseName: 'Introdução à Programação', universityId: UNIVERSITY_ID, tutorLanguage: 'pt-br', courseType: 'Programming', createdAt: NOW, updatedAt: NOW, filesCount: 0, tokensCount: 0, position: 0 },
  ];

  const enrollment = [{ courseId: 14, courseName: 'Cálculo I', enrolledAt: NOW }];
  const students = [
    { id: 501, username: 'ana.teste', email: 'ana.teste@e2e.test', firstName: 'Ana', lastName: 'Teste', externalId: 'E2E001', isActive: true, universityId: UNIVERSITY_ID, universityName: 'Uniteste', enrolledCourses: enrollment, createdAt: NOW, updatedAt: NOW },
    { id: 502, username: 'bruno.teste', email: 'bruno.teste@e2e.test', firstName: 'Bruno', lastName: 'Teste', externalId: 'E2E002', isActive: true, universityId: UNIVERSITY_ID, universityName: 'Uniteste', enrolledCourses: enrollment, createdAt: NOW, updatedAt: NOW },
    { id: 503, username: 'carla.teste', email: 'carla.teste@e2e.test', firstName: 'Carla', lastName: 'Teste', externalId: 'E2E003', isActive: true, universityId: UNIVERSITY_ID, universityName: 'Uniteste', enrolledCourses: enrollment, createdAt: NOW, updatedAt: NOW },
  ];

  const professors = [
    { userId: 104, username: 'professor.e2e', email: 'professor@e2e.test', firstName: 'Paulo', lastName: 'Professor', userType: 'professor', isActive: true, isAdmin: false, universityId: UNIVERSITY_ID, universityName: 'Uniteste', professorCourseIds: [14], permissions: [], createdAt: NOW, updatedAt: NOW },
  ];

  const tokens = [
    { id: 71, token: 'e2e_token_limites_0000000000000000000000001', name: 'Turma 2027.1', description: 'Chave da turma', moduleId: 31, moduleName: 'Limites', courseName: 'Cálculo I', allowChat: true, allowFileAccess: true, isActive: true, createdAt: NOW, updatedAt: NOW, usageCount: 12 },
  ];

  const files = [
    { id: 91, name: 'Apostila de limites', fileName: 'limites.pdf', fileType: 'pdf', fileSize: 204800, contentType: 'application/pdf', moduleId: 31, moduleName: 'Limites', courseName: 'Cálculo I', blobUrl: 'http://files.e2e.test/limites.pdf', processingStatus: 'ready', sourceType: 'upload', createdAt: NOW, updatedAt: NOW },
  ];

  return {
    university,
    courses,
    modules,
    students,
    professors,
    tokens,
    files,
    assignments: [],
    exams: [],
    events: [],
    quizzes: [],
    corrections: [
      { kind: 'exam_attempt', examId: 40, examTitle: 'Prova 1', courseId: 14, courseName: 'Cálculo I', attemptId: 401, appealId: null, studentName: 'Ana Teste', matricula: 'E2E001', submittedAt: '2026-11-30T13:00:00Z', reviewedCount: 1, questionCount: 3 },
      { kind: 'appeal', examId: 40, examTitle: 'Prova 1', courseId: 14, courseName: 'Cálculo I', attemptId: 402, appealId: 7, studentName: 'Bruno Teste', matricula: 'E2E002', submittedAt: '2026-11-30T15:00:00Z', reviewedCount: null, questionCount: null },
    ],
    contracts: [],
    simulations: [],
    nextId: 1000,
  };
}

const emptyDashboardSummary = {
  period: '30d',
  dateRange: { start: '2026-11-01', end: '2026-12-01' },
  overview: { totalMessages: 128, totalCostUSD: 0, uniqueStudents: 3, activeModules: 2, activeCourses: 1, activeUniversities: 1 },
  growth: { messagesGrowth: 0, studentGrowth: 0, costGrowth: 0 },
  topPerformers: {},
  costBreakdown: { byProvider: {} },
  healthIndicators: { systemHealth: 'healthy', averageResponseTime: 1.2, errorRate: 0, uptime: 100 },
};

export function limitsFor(world: World) {
  return {
    maxCourses: world.university.maxCourses,
    maxModules: world.university.maxModules,
    maxStudents: world.university.maxStudents,
    currentCourses: world.courses.length,
    currentModules: world.modules.length,
    currentStudents: world.students.length,
    hasAIQuizzes: true,
    hasWhatsApp: false,
    hasAssignments: true,
    planName: 'Business',
    planSlug: 'business',
    overLimitCourseIds: [],
    overLimitModuleIds: [],
    overLimitStudentIds: [],
  };
}

function courseDetail(world: World, id: number) {
  const course = world.courses.find((c) => c.id === id);
  if (!course) return null;
  return {
    ...course,
    university: world.university,
    modules: world.modules.filter((m) => m.courseId === id),
    professors: world.professors.filter((p) => (p.professorCourseIds || []).includes(id)),
    students: world.students.filter((s) => s.enrolledCourses.some((e: any) => e.courseId === id)),
  };
}

function moduleDetail(world: World, id: number) {
  const mod = world.modules.find((m) => m.id === id);
  if (!mod) return null;
  return {
    ...mod,
    course: world.courses.find((c) => c.id === mod.courseId),
    files: world.files.filter((f) => f.moduleId === id),
    tokens: world.tokens.filter((t) => t.moduleId === id),
  };
}

/** What GET api/staff/home answers for this user (same rules as the API: professors see their courses). */
export function staffHomeFor(world: World, user: TestUser) {
  const isProfessor = user.role === 'professor' && !(user.permissions || []).includes('staff:create');
  const mine = isProfessor
    ? world.courses.filter((c) => world.professors.some((p) => p.userId === user.id && (p.professorCourseIds || []).includes(c.id)) || c.id === 14)
    : world.courses;
  const courses = mine.map((c) => {
    const mods = world.modules.filter((m) => m.courseId === c.id);
    const files = world.files.filter((f) => mods.some((m) => m.id === f.moduleId));
    const keys = world.tokens.filter((t) => mods.some((m) => m.id === t.moduleId) && t.isActive);
    const students = world.students.filter((s) => s.enrolledCourses.some((e: any) => e.courseId === c.id));
    const pending = world.corrections.filter((x) => x.courseId === c.id).length;
    const instructions = mods.some((m) => (m.systemPrompt || '').trim().length > 0);
    return {
      id: c.id, name: c.name, code: c.code, universityId: c.universityId, universityName: 'Uniteste', deactivatedAt: c.deactivatedAt ?? null,
      modulesCount: mods.length, studentsCount: students.length, filesCount: files.length, activeKeysCount: keys.length,
      hasLtiLink: false, hasAssistantInstructions: instructions, pendingReviews: pending,
      nextDeadline: c.id === 14 ? { kind: 'assignment', title: 'Lista 1', at: '2026-12-20T23:59:00Z' } : null,
      setup: { hasModules: mods.length > 0, hasMaterial: files.length > 0, hasAssistantInstructions: instructions, hasStudents: students.length > 0, hasAccess: keys.length > 0 },
    };
  });
  const ids = new Set(courses.map((c) => c.id));
  const pendingReviews = world.corrections.filter((x) => ids.has(x.courseId));
  return {
    courses,
    pendingReviews: pendingReviews.slice(0, 10),
    pendingReviewsTotal: pendingReviews.length,
    upcoming: [{ kind: 'assignment', title: 'Lista 1', courseId: 14, courseName: 'Cálculo I', at: '2026-12-20T23:59:00Z', assignmentId: 1 }],
  };
}

const notFound = (what: string) => ({ status: 404, json: { message: `${what} not found` } });

/** Registers the endpoints the dashboard needs to render its main pages. */
export function installWorld(api: MockApi, world: World, user: TestUser): void {
  // ---- session
  api.get('/api/auth/me', () => meResponse(user));
  api.post('/api/auth/refresh', { accessToken: 'refreshed', refreshToken: 'e2e-refresh' });
  api.get('/api/subscriptions/limits', () => limitsFor(world));
  api.get('/api/subscriptions/current', () => ({ id: 1, universityId: UNIVERSITY_ID, planId: 3, planName: 'Business', planSlug: 'business', status: 'active', createdAt: NOW }));

  // ---- identity: MFA status (off by default)
  api.get('/api/auth/mfa/status', { available: true, enabled: false, enabledAt: null, backupCodesLeft: 0 });

  // ---- staff home and corrections inbox
  api.get('/api/staff/home', () => staffHomeFor(world, user));
  api.get('/api/staff/corrections', ({ query }) => {
    const home = staffHomeFor(world, user);
    const ids = new Set(home.courses.map((c) => c.id));
    let items = world.corrections.filter((x) => ids.has(x.courseId));
    const counts = { examAttempts: items.filter((x) => x.kind === 'exam_attempt').length, appeals: items.filter((x) => x.kind === 'appeal').length };
    if (query.courseId) items = items.filter((x) => x.courseId === Number(query.courseId));
    if (query.kind) items = items.filter((x) => x.kind === query.kind);
    const page = Number(query.page || 1);
    const size = Number(query.size || 25);
    return { items: items.slice((page - 1) * size, page * size), total: items.length, page, size, counts };
  });

  // ---- dashboard and analytics
  api.get('/api/analytics/dashboard/unified', {
    summary: emptyDashboardSummary,
    trends: { trends: [], period: '30d' },
    todayUsage: { totalMessages: 4, uniqueStudents: 2, uniqueConversations: 3 },
    todayCost: { totalCostUSD: 0, totalMessages: 4 },
  });
  api.get('/api/analytics/dashboard/summary', emptyDashboardSummary);

  // ---- institution
  api.get('/api/universities/:id', ({ params }) =>
    Number(params[0]) === world.university.id
      ? { ...world.university, courses: world.courses }
      : notFound('University'));
  api.get('/api/universities/', ({ query }) => searchPage([world.university], query));
  api.get('/api/universities', ({ query }) => searchPage([world.university], query));
  api.get('/api/universities/:id/majors', () => world.university.majors);
  api.get('/api/universities/:id/grade-push', { universityId: UNIVERSITY_ID, url: null, enabled: false, hasSecret: false, secretHint: null });
  api.put('/api/universities/:id/settings/course-creation', ({ body }) => {
    world.university.allowProfessorCourseCreation = !!body.allow;
    return { status: 204, text: '' };
  });
  api.get('/api/universities/:id/api-keys', []);
  api.get('/api/universities/:id/api-keys/setup-info', { universityId: UNIVERSITY_ID, universityName: 'Uniteste', enabled: true });

  // ---- pricing v3 (Calculadora, contracts). The mock answers with a test-only copy of the API's engine.
  api.get('/api/pricing/catalog', CATALOG);
  api.post('/api/pricing/simulate', ({ body, query }) => simulate(body as SimInput, query.includeInternal === 'true'));
  const simulationSummary = (x: any) => ({
    id: x.id, number: x.number, institutionName: x.institutionName, universityId: x.universityId, pricingVersion: 'v3',
    createdByName: 'Admin Teste', createdAt: x.createdAt, updatedAt: x.updatedAt,
  });
  const saveSimulation = (target: any, body: any) => {
    const name = (body.institutionName || '').trim() || (body.universityId === world.university.id ? world.university.name : '');
    if (!name) return { status: 400, json: { code: 'institution_required', message: 'Informe a instituição.' } };
    Object.assign(target, {
      institutionName: name, universityId: body.universityId ?? null, input: body.input,
      results: simulate(body.input), selectedScenarios: body.selectedScenarios ?? [], updatedAt: NOW,
    });
    return null;
  };
  api.get('/api/pricing/simulations', ({ query }) => {
    const term = (query.search || '').toLowerCase();
    const items = world.simulations
      .filter((x) => !term || x.institutionName.toLowerCase().includes(term) || String(x.number) === term)
      .map(simulationSummary);
    return paginate(items, query);
  });
  api.get('/api/pricing/simulations/:id', ({ params }) =>
    world.simulations.find((x) => x.id === Number(params[0])) ?? notFound('Simulation'));
  api.post('/api/pricing/simulations', ({ body }) => {
    const sim: any = { id: world.nextId++, number: world.simulations.length + 1, createdAt: NOW };
    const refused = saveSimulation(sim, body);
    if (refused) return refused;
    world.simulations.push(sim);
    return { status: 201, json: sim };
  });
  api.put('/api/pricing/simulations/:id', ({ params, body }) => {
    const sim = world.simulations.find((x) => x.id === Number(params[0]));
    if (!sim) return notFound('Simulation');
    return saveSimulation(sim, body) ?? sim;
  });
  api.post('/api/pricing/simulations/:id/duplicate', ({ params }) => {
    const source = world.simulations.find((x) => x.id === Number(params[0]));
    if (!source) return notFound('Simulation');
    const copy = { ...structuredClone(source), id: world.nextId++, number: world.simulations.length + 1 };
    world.simulations.push(copy);
    return { status: 201, json: copy };
  });
  api.delete('/api/pricing/simulations/:id', ({ params }) => {
    world.simulations = world.simulations.filter((x) => x.id !== Number(params[0]));
    return { status: 204, text: '' };
  });

  const contractFrom = (body: any, base: any) => {
    const input = {
      chatOnlyStudents: body.chatOnlyStudents, bothStudents: body.bothStudents, gradingOnlyStudents: body.gradingOnlyStudents,
      lengthMonths: body.lengthMonths, setupFee: body.setupFee, chargeSetup: body.chargeSetup,
    };
    const key = body.pricingMode === 'Licensed'
      ? `licensed:${body.messageLimitPerStudent ?? '-'}:${body.correctionsPerStudentPerYear ?? '-'}`
      : 'per_student';
    const manual: string[] = body.manualFields ?? [];
    const negotiated = {
      chatOnly: manual.includes('priceChatOnly') ? body.priceChatOnly : null,
      both: manual.includes('priceBoth') ? body.priceBoth : null,
      gradingOnly: manual.includes('priceGradingOnly') ? body.priceGradingOnly : null,
    };
    const result = simulate({ ...input, negotiated: { [key]: negotiated } }, true);
    const sc = key === 'per_student' ? result.perStudent : result.licensed.find((x: any) => x.key === key);
    if (!sc) return { status: 400, json: { code: 'invalid_pricing_input', message: 'Opção inválida.' } };
    if (sc.anyBelowMinimum && !body.confirmBelowMinimum) {
      return { status: 400, json: { code: 'below_minimum', message: 'O preço negociado está abaixo do mínimo.' } };
    }
    if ((!body.chargeSetup || body.setupFee !== 10000) && !body.confirmSetupOverride) {
      return { status: 400, json: { code: 'setup_override_required', message: 'A implantação foi alterada.' } };
    }
    const startsAt = `${(body.startsAt || '2026-12-01').slice(0, 10)}T00:00:00Z`;
    const end = new Date(startsAt);
    end.setUTCMonth(end.getUTCMonth() + body.lengthMonths);
    return {
      ...base,
      universityId: world.university.id,
      pricingMode: body.pricingMode,
      status: 'active',
      chatOnlyStudents: body.chatOnlyStudents, bothStudents: body.bothStudents, gradingOnlyStudents: body.gradingOnlyStudents,
      messageLimitPerStudent: sc.messageLimit, messageCapScope: sc.messageLimit ? body.messageCapScope : 'student',
      correctionsPerStudentPerYear: sc.correctionsPerYear, lengthMonths: body.lengthMonths,
      startsAt, endsAt: end.toISOString(),
      priceChatOnly: sc.prices.chatOnly, priceBoth: sc.prices.both, priceGradingOnly: sc.prices.gradingOnly,
      monthlyTotal: manual.includes('monthlyTotal') ? body.monthlyTotal : sc.monthlyTotal,
      contractTotal: manual.includes('contractTotal') ? body.contractTotal : sc.contractTotal,
      setupFee: body.setupFee, chargeSetup: body.chargeSetup,
      correctionsIncluded: manual.includes('correctionsIncluded') ? body.correctionsIncluded : sc.correctionsIncluded,
      correctionsTopUps: base.correctionsTopUps ?? 0,
      manualFields: manual,
      belowMinimumConfirmed: !!body.confirmBelowMinimum, setupOverrideConfirmed: !!body.confirmSetupOverride,
      billingNote: body.billingNote ?? null, updatedAt: NOW, endedAt: null, endReason: null,
      topUps: base.topUps ?? [],
    };
  };
  const syncMode = () => {
    const active = world.contracts.find((c) => c.status === 'active');
    world.university.pricingMode = active?.pricingMode ?? 'PerStudentUnlimited';
    world.university.hasContract = !!active;
  };
  // Contract usage (card on Assinatura / detail, dashboard banner): no contract, nothing to warn about by default.
  api.get('/api/universities/:id/usage', ({ params }) => ({
    universityId: Number(params[0]), pricingMode: null, contract: null,
    chat: { month: '2026-12', dailyLimit: 75, messageLimitPerStudent: null, capScope: null, studentsUsing: 0,
      studentsContracted: null, studentsAtLimit: null, poolSize: null, poolUsed: null, renewsOn: '2027-01-01' },
    corrections: { limits: { perDay: 3, total: 7 }, maxOpenQuestions: 10, balance: null, runOutDate: null, runsOutAfterEnd: true },
    alerts: [],
  }));
  api.get('/api/universities/:id/contracts', () => world.contracts);
  api.post('/api/universities/:id/contracts', ({ body }) => {
    if (world.contracts.some((c) => c.status === 'active')) {
      return { status: 409, json: { code: 'active_contract_exists', message: 'Já existe um contrato ativo.' } };
    }
    const contract: any = contractFrom(body, { id: world.nextId++, createdAt: NOW, topUps: [] });
    if (contract.status !== 'active') return contract;
    world.contracts.push(contract);
    syncMode();
    return { status: 201, json: contract };
  });
  api.put('/api/universities/:id/contracts/:contractId', ({ params, body }) => {
    const index = world.contracts.findIndex((c) => c.id === Number(params[1]));
    if (index < 0) return notFound('Contract');
    const next: any = contractFrom(body, world.contracts[index]);
    if (next.status !== 'active') return next;
    world.contracts[index] = next;
    syncMode();
    return next;
  });
  api.post('/api/universities/:id/contracts/:contractId/end', ({ params, body }) => {
    const contract = world.contracts.find((c) => c.id === Number(params[1]));
    if (!contract) return notFound('Contract');
    Object.assign(contract, { status: 'ended', endedAt: NOW, endReason: body?.reason ?? null });
    syncMode();
    return contract;
  });
  api.post('/api/universities/:id/contracts/:contractId/top-ups', ({ params, body }) => {
    const contract = world.contracts.find((c) => c.id === Number(params[1]));
    if (!contract) return notFound('Contract');
    const row = { id: world.nextId++, kind: 'corrections', quantity: body.quantity, priceBRL: body.quantity * 0.8, note: body.note ?? null, grantedByUserId: 1, createdAt: NOW };
    contract.topUps = [row, ...(contract.topUps ?? [])];
    contract.correctionsTopUps = (contract.correctionsTopUps ?? 0) + body.quantity;
    return { status: 201, json: row };
  });

  // ---- courses
  api.get('/api/courses/', ({ query }) => searchPage(world.courses, query));
  api.get('/api/courses', ({ query }) => searchPage(world.courses, query));
  api.get('/api/courses/:id', ({ params }) => courseDetail(world, Number(params[0])) ?? notFound('Course'));
  api.post('/api/courses/', ({ body }) => {
    const course = { id: world.nextId++, universityId: UNIVERSITY_ID, universityName: 'Uniteste', createdAt: NOW, updatedAt: NOW, modulesCount: 0, professorsCount: 0, studentsCount: 0, deactivatedAt: null, majors: [], ...body };
    world.courses.push(course);
    return course;
  });
  api.post('/api/courses', ({ body }) => {
    const course = { id: world.nextId++, universityId: UNIVERSITY_ID, universityName: 'Uniteste', createdAt: NOW, updatedAt: NOW, modulesCount: 0, professorsCount: 0, studentsCount: 0, deactivatedAt: null, majors: [], ...body };
    world.courses.push(course);
    return course;
  });
  api.get('/api/courses/:id/lifecycle', ({ params }) => ({
    courseId: Number(params[0]),
    status: 'running',
    durationMonths: 6,
    startedAt: NOW,
    expiresAt: '2027-06-01T12:00:00Z',
    removalAt: '2027-06-08T12:00:00Z',
    warningSentAt: null,
    extensionDays: 0,
    paused: false,
    deactivatedAt: null,
    studentsRemovedAt: null,
    studentsCount: world.students.length,
    hasActiveKey: true,
    unusedAlertActive: false,
    canManage: true,
  }));

  // ---- course outline and assistant
  const assistantFor = (courseId: number) => {
    const course = world.courses.find((c) => c.id === courseId);
    if (!course) return notFound('Course');
    return {
      courseId,
      instructions: course.assistantInstructions ?? null,
      modules: world.modules
        .filter((m) => m.courseId === courseId)
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
        .map((m) => ({ id: m.id, name: m.name, position: m.position ?? 0, instructions: m.systemPrompt || '', usesCourseDefault: !(m.systemPrompt || '').trim(), tutorLanguage: m.tutorLanguage })),
    };
  };
  api.get('/api/courses/:id/assistant', ({ params }) => assistantFor(Number(params[0])));
  api.put('/api/courses/:id/assistant', ({ params, body }) => {
    const course = world.courses.find((c) => c.id === Number(params[0]));
    if (course) course.assistantInstructions = body.instructions || null;
    return assistantFor(Number(params[0]));
  });
  api.put('/api/courses/:id/modules/order', ({ body }) => {
    (body.moduleIds as number[]).forEach((id, index) => {
      const mod = world.modules.find((m) => m.id === id);
      if (mod) mod.position = index;
    });
    return { status: 204, text: '' };
  });
  api.post('/api/files/:id/reprocess', ({ params }) => {
    const file = world.files.find((f) => f.id === Number(params[0]));
    if (!file) return notFound('File');
    file.processingStatus = 'pending';
    return file;
  });

  // ---- modules
  const modulesOf = (query: Record<string, string>) =>
    (query.courseId ? world.modules.filter((m) => m.courseId === Number(query.courseId)) : world.modules)
      .slice()
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name));
  api.get('/api/modules/', ({ query }) => paginate(modulesOf(query), query));
  api.get('/api/modules', ({ query }) => paginate(modulesOf(query), query));
  api.get('/api/modules/:id', ({ params }) => moduleDetail(world, Number(params[0])) ?? notFound('Module'));
  api.put('/api/modules/:id', ({ params, body }) => {
    const mod = world.modules.find((m) => m.id === Number(params[0]));
    if (!mod) return notFound('Module');
    for (const [k, v] of Object.entries(body)) if (v !== undefined && v !== null) (mod as any)[k] = v;
    return mod;
  });
  api.delete('/api/modules/:id', ({ params }) => {
    world.modules = world.modules.filter((m) => m.id !== Number(params[0]));
    return { status: 204, text: '' };
  });
  api.post('/api/modules/', ({ body }) => {
    const position = world.modules.filter((m) => m.courseId === body.courseId).length;
    const mod = { id: world.nextId++, universityId: UNIVERSITY_ID, createdAt: NOW, updatedAt: NOW, filesCount: 0, tokensCount: 0, position, ...body };
    world.modules.push(mod);
    return mod;
  });
  api.post('/api/modules', ({ body }) => {
    const mod = { id: world.nextId++, universityId: UNIVERSITY_ID, createdAt: NOW, updatedAt: NOW, filesCount: 0, tokensCount: 0, ...body };
    world.modules.push(mod);
    return mod;
  });
  api.get('/api/files/', ({ query }) =>
    paginate(query.moduleId ? world.files.filter((f) => f.moduleId === Number(query.moduleId)) : world.files, query));
  api.post('/api/files', ({ body }) => {
    const moduleId = Number(formField(body, 'ModuleId'));
    const mod = world.modules.find((m) => m.id === moduleId);
    const fileName = formField(body, 'Name') ?? 'arquivo.pdf';
    const file = { id: world.nextId++, name: fileName, fileName, fileType: fileName.split('.').pop(), fileSize: 1024, contentType: 'application/pdf', moduleId, moduleName: mod?.name, courseName: mod?.courseName, blobUrl: `http://files.e2e.test/${fileName}`, processingStatus: 'processing', sourceType: 'upload', createdAt: NOW, updatedAt: NOW };
    world.files.push(file);
    return file;
  });
  api.get('/api/aimodels/', []);
  api.get('/api/aimodels', []);
  api.get('/api/ai-models/', []);

  // ---- people
  api.get('/api/students/', ({ query }) => ({
    ...paginate(
      query.courseId
        ? world.students.filter((s) => s.enrolledCourses.some((e: any) => e.courseId === Number(query.courseId)))
        : world.students,
      query,
    ),
    activeCount: world.students.length,
  }));
  api.post('/api/students/', ({ body }) => {
    const student = {
      id: world.nextId++,
      username: body.email,
      isActive: true,
      universityId: UNIVERSITY_ID,
      universityName: 'Uniteste',
      enrolledCourses: (body.courseIds || []).map((courseId: number) => ({
        courseId,
        courseName: world.courses.find((c) => c.id === courseId)?.name ?? '',
        enrolledAt: NOW,
      })),
      createdAt: NOW,
      updatedAt: NOW,
      ...body,
    };
    world.students.push(student);
    return student;
  });
  const usersHandler = ({ query }: { query: Record<string, string> }) =>
    paginate(
      query.courseId
        ? world.professors.filter((p) => (p.professorCourseIds || []).includes(Number(query.courseId)))
        : world.professors,
      // Like the API: 10 by default, 100 at most, and `limit` is not a parameter.
      { page: query.page, size: String(Math.min(100, Number(query.size || 10))) },
    );
  api.get('/api/users', usersHandler);
  api.get('/api/users/', usersHandler);
  api.get('/api/professors/', usersHandler);
  api.get('/api/professors', usersHandler);
  api.get('/api/professoragents/by-professor', []);
  api.get('/api/professoragents/my-agent', { status: 404, json: { message: 'No agent' } });

  // ---- access keys and integrations
  api.get('/api/moduleaccesstokens/', ({ query }) =>
    paginate(query.moduleId ? world.tokens.filter((t) => t.moduleId === Number(query.moduleId)) : world.tokens, query));
  api.post('/api/moduleaccesstokens/', ({ body }) => {
    const mod = world.modules.find((m) => m.id === Number(body.moduleId));
    const token = {
      id: world.nextId++,
      token: `e2e_token_${world.nextId}_000000000000000000000000000`,
      moduleName: mod?.name,
      courseName: mod?.courseName,
      isActive: true,
      usageCount: 0,
      createdAt: NOW,
      updatedAt: NOW,
      allowChat: true,
      allowFileAccess: true,
      ...body,
    };
    world.tokens.push(token);
    return token;
  });
  api.get('/api/lti/registrations/setup-info', {
    loginUrl: 'http://api.e2e.test/api/lti/login',
    launchUrl: 'http://api.e2e.test/api/lti/launch',
    jwksUrl: 'http://api.e2e.test/api/lti/jwks.json',
    enabled: true,
  });
  api.get('/api/lti/registrations', []);

  // ---- course tabs
  api.get('/api/assignments', ({ query }) =>
    paginate(world.assignments.filter((a) => a.courseId === Number(query.courseId)), query));
  api.post('/api/assignments', ({ body }) => {
    const assignment = {
      id: world.nextId++,
      courseId: Number(formField(body, 'CourseId')),
      moduleId: formField(body, 'ModuleId') ? Number(formField(body, 'ModuleId')) : null,
      title: formField(body, 'Title') ?? '',
      description: formField(body, 'Description'),
      dueDate: formField(body, 'DueDate') ?? NOW,
      isPublished: false,
      isActive: true,
      originalFileName: 'enunciado.pdf',
      fileSizeBytes: 1024,
      contentType: 'application/pdf',
      keywords: (formField(body, 'Keywords') ?? '').split(',').filter(Boolean),
      gradingCriteria: formField(body, 'GradingCriteria'),
      createdByUserId: user.id,
      contextFiles: [],
      createdAt: NOW,
      updatedAt: NOW,
    };
    world.assignments.push(assignment);
    return assignment;
  });
  api.post('/api/assignments/:id/publish', ({ params }) => {
    const assignment = world.assignments.find((a) => a.id === Number(params[0]));
    if (!assignment) return notFound('Assignment');
    assignment.isPublished = !assignment.isPublished;
    return assignment;
  });

  // ---- exams (Provas)
  const findExam = (id: string) => world.exams.find((e) => e.id === Number(id));
  const recount = (exam: any) => {
    exam.questionCount = exam.questions.length;
    exam.totalPoints = exam.questions.reduce((sum: number, q: any) => sum + q.points, 0);
    exam.hasOpenQuestions = exam.questions.some((q: any) => q.type === 'open');
    return exam;
  };
  api.get('/api/exams', ({ query }) => world.exams.filter((e) => e.courseId === Number(query.courseId)));
  api.post('/api/exams', ({ body }) => {
    const exam = recount({
      id: world.nextId++,
      moduleName: world.modules.find((m) => m.id === body.moduleId)?.name ?? null,
      isVisible: false,
      isOpen: false,
      attemptCount: 0,
      submittedCount: 0,
      status: 'hidden',
      locked: false,
      approvedCount: 0,
      releasedCount: 0,
      canSendToBank: false,
      assistantMode: 'feedback',
      questions: [],
      createdAt: NOW,
      updatedAt: NOW,
      ...body,
    });
    world.exams.push(exam);
    return exam;
  });
  api.get('/api/exams/:id', ({ params }) => findExam(params[0]) ?? notFound('Exam'));
  api.post('/api/exams/:id/visibility', ({ params, body }) => {
    const exam = findExam(params[0]);
    if (!exam) return notFound('Exam');
    exam.isVisible = body.isVisible;
    return exam;
  });
  api.post('/api/exams/:id/open', ({ params, body }) => {
    const exam = findExam(params[0]);
    if (!exam) return notFound('Exam');
    exam.isOpen = body.isOpen;
    return exam;
  });
  api.post('/api/exams/:id/questions', ({ params, body }) => {
    const exam = findExam(params[0]);
    if (!exam) return notFound('Exam');
    const question = { id: world.nextId++, position: exam.questions.length + 1, sourceQuizId: null, bankMatch: null, sentToBankQuizId: null, sentToBankAt: null, ...body };
    exam.questions.push(question);
    recount(exam);
    return question;
  });
  api.get('/api/exams/:id/attempts', []);
  api.get('/api/exams/pins', []);
  api.get('/api/course-events', ({ query }) => world.events.filter((e) => e.courseId === Number(query.courseId)));
  api.get('/api/grading-jobs', []);
  api.get('/api/quiz-upload-jobs', []);
  api.on('GET', /^\/api\/v2\/courses\/\d+\/quizzes\/?$/, ({ request }) => {
    const id = Number(new URL(request.url()).pathname.split('/')[4]);
    const quizzes = world.quizzes.filter((q) => q.course_id === id);
    return { quizzes, total: quizzes.length, course_id: id };
  }, 'ai');

  // ---- admin lists
  api.get('/api/audit-logs', ({ query }) => paginate([], query));
  api.get('/api/semesters', []);
  api.get('/api/enem/bank', { total: 0, byYear: {}, byArea: {}, availableYears: [] });
}
