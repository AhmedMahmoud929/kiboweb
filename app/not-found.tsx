import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return <main className="wrap"><div className="empty"><h1>This page doesn’t exist</h1><p className="muted">The address may have a typing mistake.</p><Link className={buttonVariants()} href="/">Go to Today</Link></div></main>;
}
