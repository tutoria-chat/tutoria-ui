/**
 * Downloadable Moodle plugins offered on the "Configuração do AVA" page.
 *
 * The ZIPs live in `public/downloads/` and are served statically. When a plugin
 * is rebuilt, replace the ZIP in public/downloads and bump `version` +
 * `updatedAt` here so the page shows the current build and date.
 */
export interface AvaPlugin {
  /** Static path served from public/. */
  file: string;
  /** Human release version (matches version.php `release`). */
  version: string;
  /** ISO date (YYYY-MM-DD) the ZIP was last rebuilt — shown in the UI. */
  updatedAt: string;
  /** Approx download size, shown next to the button. */
  size: string;
  /** Optional illustrated usage guide for professors (PDF), also served from public/. */
  guide?: string;
  /** Optional illustrated install guide for the Moodle administrator (PDF). */
  installGuide?: string;
}

export const AVA_PLUGINS: Record<'activity' | 'block' | 'grading' | 'integrity', AvaPlugin> = {
  activity: {
    file: '/downloads/tutoria-plugin.zip',
    version: '1.0.0',
    updatedAt: '2026-09-08',
    size: '34 KB',
  },
  block: {
    file: '/downloads/tutoria-block.zip',
    version: '1.0.2',
    updatedAt: '2026-09-08',
    size: '16 KB',
  },
  // Assistente de Correção — Moodle quiz report plugin (quiz_tutoria). The ZIP's
  // root folder is `tutoria/`; Moodle installs it to mod/quiz/report/tutoria.
  grading: {
    file: '/downloads/quiz-tutoria.zip',
    version: '1.12.0',
    updatedAt: '2026-12-18',
    size: '93 KB',
    // pt-BR only. The plugin's in-page help links here too
    // (quiz_tutoria report.php GUIDE_URL) — keep the path stable.
    guide: '/downloads/guia-assistente-de-correcao.pdf',
    // Install guide (tutoria-guides/guia-instalacao, build.sh): download, key, install, first test.
    installGuide: '/downloads/guia-instalacao-plugins-tutoria.pdf',
  },
  // Integridade nas Avaliações — Moodle quiz access rule (quizaccess_integridade).
  // Optional companion: records integrity signals during quizzes and shows them
  // in the grading assistant. The ZIP's root folder is `integridade/`; Moodle
  // installs it to mod/quiz/accessrule/integridade.
  integrity: {
    file: '/downloads/quizaccess-integridade.zip',
    version: '1.1.2',
    updatedAt: '2026-12-05',
    size: '52 KB',
  },
};
