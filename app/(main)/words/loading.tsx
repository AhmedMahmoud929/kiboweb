import { Gap } from '@/components/common';

export default function Loading() {
  return (
    <main className="wrap" aria-busy="true">
      <h1 className="mb-6">My words</h1>
      <span className="sr" role="status">Loading</span>
      <ul className="rows wl">
        {Array.from({ length: 8 }, (_, i) => (
          <li key={i} className="flex h-[73px] items-center gap-6"><Gap w={72} h={52} /><Gap w={140} h={18} /><span className="flex-1" /><Gap w={120} h={18} /></li>
        ))}
      </ul>
    </main>
  );
}
