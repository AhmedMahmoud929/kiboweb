import type { Metadata } from 'next';
import { CheckCards } from '@/components/add/check-cards';

export const metadata: Metadata = { title: 'Check new cards' };
export default function Page() { return <CheckCards />; }
