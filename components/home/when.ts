/** Short, human dates for staff lists: "hoje 14:00", "amanhã", "em 3 dias", "12 de jan.". */
export function formatWhen(iso: string, locale: string, now = new Date()): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const startOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOf(date) - startOf(now)) / 86_400_000);
  const time = date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (days === 0 || days === 1 || days === -1) return `${rtf.format(days, 'day')} · ${time}`;
  if (days > 1 && days <= 6) return `${rtf.format(days, 'day')} · ${time}`;
  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

export function timeOfDayGreeting(now = new Date()): 'morning' | 'afternoon' | 'evening' {
  const h = now.getHours();
  if (h < 12) return 'morning';
  if (h < 18) return 'afternoon';
  return 'evening';
}
