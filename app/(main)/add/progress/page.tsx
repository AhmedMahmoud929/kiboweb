import type { Metadata } from 'next';
import { Making } from '@/components/add/making';

export const metadata: Metadata = { title: 'Making cards' };
export default function Page() { return <Making />; }
