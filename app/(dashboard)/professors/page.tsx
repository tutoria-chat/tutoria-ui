import { redirect } from 'next/navigation';

/** Staff management now lives in Pessoas → Equipe. */
export default function ProfessorsRedirect() {
  redirect('/people?section=team');
}
