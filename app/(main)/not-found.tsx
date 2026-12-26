import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return <main className="wrap"><div className="empty"><h1>This word isn’t here</h1><p className="muted">It may have been deleted.</p><Link className={buttonVariants()} href="/words">My words</Link></div></main>;
}
