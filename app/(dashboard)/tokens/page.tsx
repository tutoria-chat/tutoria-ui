import { redirect } from 'next/navigation';

/** Access keys now live in the Integrations hub. */
export default function TokensRedirect() {
  redirect('/integrations?section=keys');
}
