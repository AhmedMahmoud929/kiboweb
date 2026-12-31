import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Login } from '@/components/login';
import { publicAddress } from '@/lib/hosted';
import { signedIn } from '@/lib/session';

export const metadata: Metadata = { title: 'Sign in' };

export default async function Page() {
  if (!publicAddress() || await signedIn()) redirect('/');
  return <Login />;
}
