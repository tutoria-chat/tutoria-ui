import { redirect } from 'next/navigation';

/** Retired: this page showed sample numbers, not real data. Real figures are on Início and Relatórios. */
export default function Retired() {
  redirect('/dashboard');
}
