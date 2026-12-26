import { Gap } from '@/components/common';

export default function Loading() {
  return (
    <main className="wrap">
      <div className="today" aria-busy="true">
        <span className="sr" role="status">Loading</span>
        <div className="scene"><span className="ph sk" /></div>
        <div className="duo">{[0, 1].map((i) => <section key={i}><Gap w="55%" h={24} /><Gap w="100%" h={32} mt={20} /><Gap w="80%" h={14} mt={16} /></section>)}</div>
      </div>
    </main>
  );
}
