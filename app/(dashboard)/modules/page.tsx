import { redirect } from 'next/navigation';

/** Retired: modules live inside their discipline (Disciplinas, then Conteúdo). */
export default function Retired() {
  redirect('/courses');
}
