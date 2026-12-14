import { redirect } from 'next/navigation';

/**
 * The Moodle setup now lives in the Integrations hub. Keep /ava?tab=grading working:
 * the Moodle grading plugin links to it.
 */
export default async function AvaRedirect({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const tab = typeof params.tab === 'string' ? params.tab : null;
  redirect(tab ? `/integrations?section=moodle&tab=${encodeURIComponent(tab)}` : '/integrations?section=moodle');
}
