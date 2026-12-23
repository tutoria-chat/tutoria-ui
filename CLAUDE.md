# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 🚨 Branching & Deployment — READ FIRST

**tutoria-ui deploys from the `dev` branch (AWS Amplify).** This mirrors tutoria-widget, which also deploys from `dev`.

- **Do ALL work on `dev`.** Commit and push to `dev`.
- **NEVER commit or push to `main`** unless the user EXPLICITLY says "work on main" for this repo. `main` is not the deployment branch and must not receive feature work by default.
- Before committing, confirm the checked-out branch is `dev` (`git rev-parse --abbrev-ref HEAD`).
- For multi-repo git operations, use `git -C <path> …` (never parallel `cd …; git …` — parallel shells share one working directory and the `cd`s race, landing commits on the wrong repo/branch).

## Development Commands

- **Start development server**: `npm run dev` (runs on http://localhost:3000)
- **Build for production**: `npm run build`
- **Start production server**: `npm start`
- **Lint code**: `npm run lint`

## End-to-end tests (Playwright)

- `npm run test:e2e` builds into `.next-e2e` and runs the suite on port 3100 against a fully mocked API. It needs no backend and no credentials, and does not touch a dev server on :3000. Run it before every push. `npm run test:e2e:dev` uses `next dev` and is faster while writing tests.
- Tests live in `e2e/`. `e2e/support/test.ts` gives each test `as(role)` (signs in as manager, professor, super_admin, tutor or platform_coordinator with the real seeded permissions), `api` (the mock, records every call) and `world` (a small fictional institution in memory, `e2e/support/world.ts`).
- A test fails when the page throws or calls an endpoint that has no mock handler. When a page starts calling a new endpoint, add the handler to `world.ts`; do not add to the tolerated list in `test.ts` without a reason.
- Assert what the dashboard sends to the API (`api.callsTo(...)`), not only what it shows. Those request contracts are what must survive UI redesigns.
- When navigation or labels change on purpose, change the expectations in the same commit.

## Staff information architecture (Phase 0 redesign)

Navigation follows the person's job, not the feature list (plan: `tutoria-guides/planos/ava/TUTORIA_AVA_ENGINEERING_PLAN.md` section 11).
- Sidebar (`components/layout/sidebar.tsx`, `buildNavSections`): Início · Ensino (Disciplinas with the user's courses listed under it, Correções with a pending count, Alunos for non-admins, Meu assistente) · Instituição (Pessoas, Integrações, Relatórios, Instituição, Assinatura, Auditoria) · Recursos · Plataforma (super admins). Change the sidebar tests in `e2e/navigation.spec.ts` in the same commit.
- `/dashboard` is "what needs me today" for staff (`GET api/staff/home`, cached by `lib/hooks/use-staff-home.ts` and shared with the sidebar and the course overview; falls back to the course list when the endpoint is missing). Super admins keep `components/dashboard/classic-home.tsx`. Never show AI cost outside super-admin views.
- Course workspace `/courses/[id]`: areas Visão geral (setup checklist, `components/courses/course-overview.tsx`) · Conteúdo · Atividades (Tarefas, Provas, Banco de Questões, Correção assistida) · Pessoas · Agenda · Configurações. `?tab=` keeps the leaf tab names (`modules`, `students`, `assignments`, `provas`, …) so old links work; `&exam=<id>` opens one exam. Features outside the plan show a locked card, never disappear.
- Hubs: `/integrations?section=overview|moodle|lti|keys|grades` and `/people?section=students|team` render the former pages from `components/integrations/*` and `components/people/*` inside `EmbeddedPage` (their PageHeader becomes an h2). `/tokens`, `/ava` (keeps `?tab=grading`, the Moodle plugin links to it) and `/professors` redirect there.
- Modules live inside their discipline. Conteúdo (`components/modules/module-outline.tsx`) is the outline: one card per module (order = `Module.position`, drag or "Mover"), expanded body = material (`module-material.tsx`: upload, YouTube, per-file status with retry) + tasks/exams placed in it + "Adicionar". The module side panel (`module-panel.tsx`, URL `?module=<id>&panel=assistant|access|general`) holds the assistant (`assistant-editor.tsx`: course instructions or its own, language, content type under Avançado), access keys (copy student link, embed, test as student; no session-token warnings) and basic data. `/modules/{id}` → `?tab=modules&focus=<id>`, `/modules/{id}/edit` → panel, `/modules/create?courseId=` → create dialog. The course tab Assistente edits the course-wide default (`api/courses/{id}/assistant`); an empty module prompt means "use the course's". A ready course opens on Conteúdo.
- Layout by width (`lib/hooks/use-media-query.ts`): the module panel is a slide-over below 1400px, docks beside the outline from `SPLIT_VIEW_QUERY` (1400px), and from `WIDE_VIEW_QUERY` (2200px) gets a live test of the module's assistant beside it (`module-test-pane.tsx`: staff widget in test mode in an iframe, restarts on save, closing is remembered in localStorage `tutoria_module_test_pane`). Root font is 100%: wide screens get more columns, not bigger text. `/universities/[id]` uses `?section=courses|professors|institution`.
- Page access: `lib/route-access.ts` is the one table of who may open each dashboard page; `RouteAccessGuard` (in the layout) shows a "not available for your role" card instead of a blank page. When you add a page or a sidebar entry, add its rule; `e2e/navigation.spec.ts` fails if a sidebar link is refused by the table. `/admin`, `/admin/system-stats` (sample data) and `/modules` (modules live in their discipline) are retired redirects. Super admin pages with sub-areas use `?section=` (`/models`, `/universities/[id]/edit`).
- `/corrections` is the single inbox (`GET api/staff/corrections`); items open the Provas review window.
- Identity: login handles `{ mfaRequired, mfaToken }` and posts the code to the app route `/api/auth/mfa/verify`; account settings → Segurança turns MFA on (QR via `qrcode`). "Entrar como" (`ImpersonateButton` in Pessoas → Equipe) keeps the real session in localStorage `tutoria_impersonation_origin` and shows `ImpersonationBanner` until "Voltar para minha conta".
- Naming: "Alunos" (never "Estudantes") and "Tarefas" for assignments in pt-BR; keep the three locales in step.
- `e2e/accessibility.spec.ts` runs axe (WCAG 2.2 AA tags) on the main pages and fails on serious/critical issues.

## Pricing v3: Calculadora and "Contrato e preço" (super admin)

- `/admin/calculator` (`components/pricing/calculator.tsx`, sidebar "Calculadora", super_admin only) and the
  `?section=contract` tab of `/universities/[id]/edit` (`contract-section.tsx`) share the same pieces: `PricingInputs`
  (three student counts with the stepped `StudentCountInput`: 100–1.000 by 50, 1.000–10.000 by 250, 10.000–50.000 by
  1.000; prazo; implantação + "Cobrar implantação"), `useSimulation` (POST `api/pricing/simulate`, 250 ms debounce) and
  `ScenarioDetail`. **The dashboard never computes a price**: every value comes from TutoriaApi's engine; negotiated
  prices go to the server and come back with totals. Labels: "Por aluno, sem limite" / "Licenciado" (`pricing.modes`).
- The default view never asks for internals; "Visão interna" refetches with `includeInternal=true` (blocks, minimums,
  break-even). Never AI costs. Use it only off-screen from the customer.
- "Exportar PDF" (`lib/pricing-pdf.ts`, jspdf + autotable, logo `public/brand/tutoria-logo.png`) saves the simulation
  first (the PDF needs its number). It prints only customer values; `e2e/pricing.spec.ts` reads the PDF text and fails
  on blocks, 4.990, minimums, break-even, percentages, vendors, costs or any e-mail but servico@tutoria40.com.br.
- "Usar no contrato" passes the chosen option through sessionStorage `tutoria_contract_prefill`. Contract derived fields
  follow the engine until edited by hand (manual lock, "Voltar ao automático", "Recalcular tudo"); 400 `below_minimum`
  / `setup_override_required` open a confirm dialog and resend with the confirmation (the API audits it).
- Contract start/end are calendar days stored at midnight UTC: format them with `timeZone: 'UTC'`; timestamps stay local.
- e2e: `e2e/support/pricing-engine.ts` is a TEST-ONLY copy of the formula so the mocked API answers like the real one.
- Corrections (1 = one student's whole test): `?section=grading` shows `components/universities/corrections-card.tsx`
  (limits of the mode, Licensed balance, tests per quiz, "Zerar" with a reason → `api/universities/{id}/corrections/reset`).
  Provas review: "Corrigir prova" (`review-correct-test.tsx`, Python `ai-correction`, up to 3 per test, count = the API's `assistantRequestsUsed`) drafts the whole
  test; each suggestion shows only after this reviewer's "Li a resposta inteira" (the API hides it). The PDF prints each
  option's attempt limits from the catalog (`licensedCorrectionLimits` / `perStudentCorrectionLimits`).
- Usage (phase 5): `components/pricing/usage-card.tsx` ("Uso do contrato", `GET api/universities/{id}/usage`) on
  Assinatura (staff with subscription:manage) and on the university detail `?section=institution` (super admin); counts
  only ("X de Y"), never percentages or the formula. `components/layout/usage-banner.tsx` (in the dashboard layout, staff
  with subscription:manage, not super admins) shows the most urgent `alerts` code; "Fechar" hides that code for 24 h
  (localStorage `tutoria_usage_banner_dismissed`). `e2e/support/world.ts` answers usage with no contract and no alerts.

## Architecture Overview

This is a Next.js 15 application with App Router using TypeScript and Tailwind CSS. The project follows modern React patterns with shadcn/ui components.

### Key Dependencies
- **UI Framework**: Next.js 15 with App Router and React 19
- **Styling**: Tailwind CSS 4 with shadcn/ui components (New York style)
- **Component Library**: Radix UI primitives with custom styling
- **State Management**: Built-in React hooks with custom utilities
- **API Client**: Custom fetch wrapper with timeout and error handling

### Project Structure
- `app/` - Next.js App Router pages and layouts
- `components/ui/` - Reusable shadcn/ui components 
- `components/examples/` - Demo/example components showing usage patterns
- `lib/` - Utility functions, API client, constants, and custom hooks
- `public/` - Static assets

### Component Patterns
- Uses shadcn/ui configuration with "New York" style and CSS variables
- Components follow Radix UI + class-variance-authority pattern
- Utility-first CSS with Tailwind and custom utility functions
- Path aliases configured: `@/` maps to project root

### Pickers
Anything that lists records (institutions, disciplines, modules, people) is a searchable combobox, never a plain
`Select`/`<select>`; those are for short fixed lists (role, language, status). `e2e/pickers.spec.ts` fails otherwise.
- `UniversityCombobox` and `CourseCombobox` search on the server. The API caps every page at 100 (and ignores `limit`),
  so a list loaded once and filtered in the browser misses records. Keep the picked label in state (`selectedLabel`).
- `Combobox` is for lists already complete in memory (a discipline's modules); `getCoursesByUniversity` and
  `getEveryProfessor` read every page for the multi-selects and for tables that filter in the browser (Equipe).
- Picking the current option again clears it unless `required` or `clearOptionLabel` is set: set one of them whenever
  empty means something wider ("whole institution").

### Loading States
**IMPORTANT**: Always use the custom `LoadingSpinner` component for loading states in pages.

```typescript
import { LoadingSpinner } from '@/components/ui/loading-spinner';

// For full-page loading states
if (loading) {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <LoadingSpinner size="xl" className="text-primary" />
    </div>
  );
}
```

Available sizes: `sm`, `md`, `lg`, `xl`
- Use `xl` for full-page loading states (no text)
- Use smaller sizes for inline loading indicators

### API Architecture
- Custom `ApiClient` class in `lib/api.ts` with timeout, error handling, and standard HTTP methods
- Environment-based API URL configuration (`NEXT_PUBLIC_API_URL`)
- Custom hooks for data fetching (`useFetch`, `usePost`) in `lib/hooks.ts`
- Centralized constants and endpoints in `lib/constants.ts`

### Utility Functions
The `lib/utils.ts` file contains essential utilities including:
- `cn()` for class name merging with clsx and tailwind-merge
- Date formatting, text manipulation, and validation helpers
- Debounce utility and ID generation functions

### TypeScript Configuration
- Strict mode enabled with modern ES2017 target
- Path mapping configured for `@/*` imports
- Next.js plugin integration for optimal bundling

## CRITICAL Rules

### TypeScript Type Safety
**ALWAYS check types before making changes**:
1. Read backend schema files in `D:\Users\Steve\code\tutoria-api\app\schemas\` to verify data structures
2. Ensure frontend TypeScript interfaces match backend Pydantic schemas exactly
3. Never assume field names or types - always verify with backend code first
4. Run TypeScript compiler (`npx tsc --noEmit`) to check for errors before committing

### User Management Endpoints
**CRITICAL**: The application uses a unified Users table. For ANY user-related operations (professors, super_admins, students):

1. **Use the `/auth/users/` endpoints** - NOT legacy endpoints like `/super-admin/super-admins/` or `/professors/`
2. **Available user endpoints**:
   - `POST /auth/users/create` - Create any user type (professor, super_admin, student)
   - `GET /auth/users/` - Get all users (filtered by type if needed)
   - `GET /auth/users/{id}` - Get specific user
   - `PUT /auth/users/{id}` - Update user basic info (first_name, last_name, email, username)
   - `PATCH /auth/users/{id}/activate` - Activate user
   - `PATCH /auth/users/{id}/deactivate` - Deactivate user
   - `DELETE /auth/users/{id}` - Permanently delete user
   - `POST /auth/reset-password-request` - Generate password reset link (requires username and user_type)

3. **Legacy endpoints are deprecated** - only use for backward compatibility when necessary

### Development Server
**NEVER start the dev server without asking permission first**:
- User may already have it running in another terminal
- Running multiple dev servers causes conflicts and instability
- Always ask: "Would you like me to start the dev server?" before running `npm run dev`

## Security TODOs

### Authentication & Authorization
1. **TODO: Implement client_id/secret authentication for login endpoint**
   - Currently `/auth/login` is public but should have proper client authentication
   - Add client_id/client_secret validation to prevent unauthorized access
   - Consider implementing OAuth 2.0 client credentials flow

2. **TODO: Review and secure public registration endpoints**
   - `/auth/student/register` - Currently public, may need additional security (CAPTCHA, email verification)
   - `/auth/professor/register` - Currently public, should require admin approval or invitation token
   - Consider implementing invitation-only registration for professors
   - Add rate limiting to prevent abuse

## Internationalization (i18n)

This application uses `next-intl` for internationalization with support for English, Spanish, and Portuguese (Brazil).

### Translation Files
- Located in `i18n/messages/` directory
- `en.json` - English translations
- `es.json` - Spanish translations
- `pt-br.json` - Portuguese (Brazil) translations

### Translation Rules
**CRITICAL**: Always use translations for user-facing text. Never hardcode labels, messages, or descriptions.

1. **Always create translations** for any user-facing text:
   - Button labels, form labels, descriptions, messages, errors, etc.
   - Add the translation key to ALL three language files (en.json, es.json, pt-br.json)
   - Use the `useTranslations` hook: `const t = useTranslations('namespace')`

2. **Fix hardcoded text** when you encounter it:
   - Replace hardcoded strings with translation keys
   - Only exception: If there's a comment saying "Hardcoded for X reason"
   - Example: Change `"Loading..."` to `{t('loading')}`

3. **Translation key structure**:
   - Organize by page/feature namespace (e.g., `courses`, `modules`, `common`)
   - Use descriptive, hierarchical keys (e.g., `courses.form.nameLabel`, `common.pagination.rowsPerPage`)
   - Common translations go in `common` namespace for reuse

4. **Adding new translations**:
   ```typescript
   // In component
   import { useTranslations } from 'next-intl';
   const t = useTranslations('courses');

   // Use translation
   <span>{t('createButton')}</span>
   ```

5. **Translation with variables**:
   ```typescript
   // In JSON
   "showing": "Showing {from} to {to} of {total} records"

   // In code
   {t('pagination.showing', { from: 1, to: 10, total: 100 })}
   ```