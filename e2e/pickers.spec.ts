import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { test, expect, pick } from './support/test';
import { searchPage, type World } from './support/world';
import { UNIVERSITY_ID } from './support/auth';

/**
 * Pickers that list records (institutions, disciplines, modules, people) are searchable. Institutions and
 * disciplines search on the server: the API returns at most 100 per page, so filtering a loaded list misses some.
 */

const institutions = [
  { id: UNIVERSITY_ID, name: 'Uniteste', code: 'UNI' },
  ...Array.from({ length: 120 }, (_, i) => ({ id: 1000 + i, name: `Instituição ${String(i + 1).padStart(3, '0')}`, code: `I${i + 1}` })),
];

function manyCourses(world: World) {
  for (let i = 1; i <= 120; i++) {
    world.courses.push({ ...world.courses[0], id: 5000 + i, name: `Disciplina ${String(i).padStart(3, '0')}`, code: `D${i}` });
  }
}

/** Types in the open picker and chooses the only match. */
async function searchAndPick(page: Page, combobox: ReturnType<Page['getByRole']>, term: string) {
  await combobox.click();
  await page.getByPlaceholder(/^Buscar/).last().fill(term);
  await page.getByRole('option', { name: term }).click();
  await expect(combobox).toContainText(term);
}

test('invite: the institution is searched on the server and survives a role change', async ({ page, as, api }) => {
  await as('super_admin', { universityId: undefined });
  api.get('/api/universities/', ({ query }) => searchPage(institutions, query));
  let sent: unknown;
  api.post('/api/invitations/bulk', ({ body }) => { sent = body; return { invited: [], added: [], alreadyMembers: [], errors: [] }; });
  await page.goto('/users/create');
  await pick(page, page.getByRole('combobox', { name: /Função/ }), 'Gestor');
  const institution = page.getByRole('combobox', { name: /Instituição de Ensino/ });
  await searchAndPick(page, institution, 'Instituição 118');
  // Choosing the same one again keeps it: the field is required.
  await searchAndPick(page, institution, 'Instituição 118');
  await pick(page, page.getByRole('combobox', { name: /Função/ }), 'Aluno');
  await pick(page, page.getByRole('combobox', { name: /Função/ }), 'Professor');
  await expect(institution).toContainText('Instituição 118');

  await page.locator('input[type="text"]').last().fill('nova@uni.br');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Enviar Convites' }).click();
  await expect.poll(() => sent).toMatchObject({ universityId: 1117, userType: 'professor', emails: ['nova@uni.br'] });
});

test('students: filter, import and unenroll find a discipline past the first 100', async ({ page, as, world, api }) => {
  await as('manager', { isAdmin: true });
  manyCourses(world);
  await page.goto('/people?section=students');
  await searchAndPick(page, page.getByRole('combobox', { name: 'Filtrar por Disciplina' }), 'Disciplina 117');
  await expect.poll(() => api.callsTo('GET', '/api/students/').at(-1)?.query.courseId).toBe('5117');

  await page.getByRole('button', { name: /Importar/ }).first().click();
  const dialog = page.getByRole('dialog').first();
  const course = dialog.getByRole('combobox');
  // The list scrolls with the wheel inside a dialog, and loads the next page at the end.
  await course.click();
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option').first()).toBeVisible();
  await list.hover();
  await page.mouse.wheel(0, 400);
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  await searchAndPick(page, course, 'Disciplina 119');
});

test('unenroll: choosing the same discipline again never widens it to the whole institution', async ({ page, as, world }) => {
  await as('manager', { isAdmin: true });
  manyCourses(world);
  await page.goto('/people?section=students');
  await page.getByRole('button', { name: /Remover|Desmatricular/ }).first().click();
  const scope = page.getByRole('dialog').first().getByRole('combobox');
  await expect(scope).toContainText(/instituição/i);
  await searchAndPick(page, scope, 'Disciplina 116');
  await scope.click();
  await page.getByPlaceholder(/^Buscar/).last().fill('Disciplina 116');
  await page.getByRole('option', { name: 'Disciplina 116' }).click();
  await expect(scope).toContainText('Disciplina 116');
});

test('LTI: each link lists the disciplines of its own institution', async ({ page, as, api, world }) => {
  await as('super_admin');
  manyCourses(world);
  api.get('/api/lti/registrations', [{ id: 1, name: 'Moodle', issuer: 'https://m', clientId: 'c', deploymentId: 'd', universityId: 77, isActive: true }]);
  api.get('/api/lti/registrations/1/contexts', [{ id: 9, contextId: 'ctx', contextTitle: 'Turma A', isMapped: false }]);
  api.put(/contexts\/9/, ({ body }) => ({ id: 9, contextId: 'ctx', contextTitle: 'Turma A', isMapped: true, ...body }));
  await page.goto('/integrations?section=lti');
  await page.getByRole('button', { name: /https:\/\/m/ }).click();
  const link = page.getByRole('combobox', { name: /Turma A/ });
  await searchAndPick(page, link, 'Disciplina 120');
  expect(api.callsTo('GET', '/api/courses/').at(-1)?.query).toMatchObject({ universityId: '77', search: 'Disciplina 120' });
});

test('Meu assistente: super admins search every institution, and the last one is remembered', async ({ page, as, api }) => {
  const list = [
    { id: 1, name: 'TutorIA Estudantes', code: 'TUTORIA-ESTUDANTES' },
    { id: 2, name: 'Faculdade Norte', code: 'FN' },
    { id: 3, name: 'Faculdade Sul', code: 'FS' },
  ];
  await as('super_admin');
  api.get('/api/universities/', ({ query }) => searchPage(list, query));
  api.get('/api/universities/:id', ({ params }) => list.find((u) => u.id === Number(params[0])) ?? { status: 404, json: {} });
  await page.goto('/professor-agent');
  const picker = page.getByRole('combobox', { name: /nstitui/ });
  await expect(picker).toContainText('Faculdade Norte'); // the first one that has classes
  await picker.click();
  await expect(page.getByRole('option')).toHaveCount(2); // the student-app tenant is left out
  await page.getByRole('option', { name: 'Faculdade Sul' }).click();
  await expect(picker).toContainText('Faculdade Sul');
  await page.reload();
  await expect(picker).toContainText('Faculdade Sul');
});

test('module pickers can be searched', async ({ page, as }) => {
  await as('professor');
  await page.goto('/courses/14?tab=quiz-bank');
  const origin = page.getByRole('combobox', { name: /Módulo|módulo/ });
  await searchAndPick(page, origin, 'Derivadas');
});

test('Equipe lists every professor, not only the first page of the API', async ({ page, as, world }) => {
  await as('manager', { isAdmin: true });
  const total = world.professors.length + 130;
  for (let i = 1; i <= 130; i++) {
    world.professors.push({ ...world.professors[0], userId: 7000 + i, id: 7000 + i, email: `prof${i}@uni.br`, firstName: 'Docente', lastName: `Número ${i}` });
  }
  await page.goto('/people?section=team');
  await expect(page.getByText(String(total), { exact: true }).first()).toBeVisible();
  // Searching from a later page still shows the match.
  await page.getByRole('button', { name: /Próxim/ }).first().click();
  await page.getByPlaceholder(/Buscar|Pesquisar/).last().fill('prof130@');
  await expect(page.getByText('Docente Número 130')).toBeVisible();
});

test('no plain select lists records', () => {
  const records = /\b\w*(universit|institution|course|module|professor|student|user|exam|major)\w*(\?)?\s*(\.filter\([^\n]*\))?\.map\([^\n]*=>\s*\(?\s*<(SelectItem|option)\b/gi;
  const files = ['app', 'components'].flatMap((root) =>
    readdirSync(join(__dirname, '..', root), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.tsx'))
      .map((f) => join(root, f)));
  const offenders = files.filter((f) => {
    const found = readFileSync(join(__dirname, '..', f), 'utf8').match(records) ?? [];
    return found.some((m) => !/courseTypes?\.map|COURSE_TYPES/i.test(m)); // a fixed list of three content types
  });
  expect(offenders, 'use UniversityCombobox, CourseCombobox or Combobox').toEqual([]);
});
