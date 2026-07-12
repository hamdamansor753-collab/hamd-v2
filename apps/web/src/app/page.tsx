import { redirect } from 'next/navigation';
import { getHamdSession } from '@/lib/session';

export default async function RootPage() {
  const session = await getHamdSession();
  redirect(session ? '/dashboard' : '/login');
}
