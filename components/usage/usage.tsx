'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { count, dayName, longDate, shortDate } from '@/lib/client/format';
import type { ProviderId, Usage, UsageRow } from '@/lib/contract';
import { PROVIDER_INFO } from '@/lib/providers';
import { dollars, groupBy, jobOf, purposeOf, spansOf, sumOf, tokens, tokensOf, type Span, type Sum } from '@/lib/usage';
import { Segmented } from '../common';
import { Logo } from '../settings/pickers';

const PERIODS = [{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 0, label: 'All' }];

export function UsagePage({ usage: { since, today, rows: all } }: { usage: Usage }) {
  const [period, setPeriod] = useState(30);
  const from = period ? today - period + 1 : Math.min(since, all[0]?.day ?? since);
  const rows = all.filter((r) => r.day >= from);
  const sum = sumOf(rows);
  const total = tokensOf(sum);
  const plans = [...new Set(rows.filter((r) => PROVIDER_INFO[r.provider].kind === 'program').map((r) => r.provider))];
  const keys = [...new Set(rows.filter((r) => PROVIDER_INFO[r.provider].kind === 'key').map((r) => r.provider))];
  const silent = groupBy(rows.filter((r) => r.silent), (r) => r.provider);
  const models = groupBy(rows, (r) => `${r.provider} ${r.model}`);
  return (
    <main className="wrap">
      <div className="head"><h1>AI usage</h1><Segmented label="Period" value={period} options={PERIODS} onChange={setPeriod} /></div>
      {rows.length ? (
        <>
          <p className="big num">{tokens(total)} <small>tokens</small></p>
          <p className="muted mt-2 num">{tokens(sum.input)} read, {tokens(sum.output)} written, in {count(sum.calls, 'request')}</p>
          <Chart spans={spansOf(rows, from, today)} />
          <div className="uses">
            <section>
              <h2>What it was for</h2>
              {groupBy(rows, jobOf).map((job) => (
                <div key={job.key} className="one-job">
                  <h3><span>{job.key}</span><span className="num">{job.sum.silent === job.sum.calls ? '' : tokens(tokensOf(job.sum))}</span></h3>
                  <ul className="rows">{groupBy(job.rows, purposeOf).map((g) => <Line key={g.key} name={g.key} sum={g.sum} total={total} />)}</ul>
                </div>
              ))}
            </section>
            <section>
              <h2>Who did it</h2>
              <ul className="rows">{models.map(({ key, rows: [first], sum: s }) => first && <Line key={key} name={<ModelName row={first} />} sum={s} total={total} />)}</ul>
            </section>
          </div>
        </>
      ) : (
        <div className="empty"><h2>{all.length ? 'Nothing in this period' : 'Nothing counted yet'}</h2><p className="muted">{all.length ? 'Choose a longer one to see earlier use.' : 'Add a word or check a sentence, and the tokens it takes show up here.'}</p></div>
      )}
      <section className="about sm muted">
        <h2>Good to know</h2>
        <ul>
          <li>Counting started on {longDate(since)}. Anything before that isn’t here.</li>
          {plans.length > 0 && <li>{list(plans)} {plans.length === 1 ? 'uses your own plan' : 'use your own plans'}, so you don’t pay for {plans.length === 1 ? 'its' : 'their'} tokens one by one. They count towards the limits of the plan.</li>}
          {keys.length > 0 && <li>{keys.map((p, i) => <span key={p}>{i > 0 && ' '}{costText(p, sumOf(rows.filter((r) => r.provider === p)))}</span>)}</li>}
          {silent.map((g) => <li key={g.key}>{PROVIDER_INFO[g.key as ProviderId].short} didn’t say how many tokens {g.sum.silent === g.sum.calls ? 'it used' : `${count(g.sum.silent, 'request')} used`}, so the real total is higher.</li>)}
          <li>“Read” is everything sent to the AI: its instructions, your sentence, photos. Part of it can come from the provider’s cache, which weighs less.</li>
          <li>Requests that failed or were stopped halfway aren’t counted.</li>
        </ul>
        <p><Link href="/settings">Change who does each job</Link></p>
      </section>
    </main>
  );
}

const list = (providers: ProviderId[]) => new Intl.ListFormat('en').format(providers.map((p) => PROVIDER_INFO[p].short));
const costText = (provider: ProviderId, { cost }: Sum) => {
  const { short } = PROVIDER_INFO[provider];
  return cost === null ? `${short} is paid by use. Your bill is in your ${short} account.` : `${short} charged ${dollars(cost)} in this period.`;
};

const ModelName = ({ row: { provider, model } }: { row: UsageRow }) => <span className="logoed"><Logo provider={provider} /><span>{PROVIDER_INFO[provider].short} <span className="muted">{PROVIDER_INFO[provider].models.find((m) => m.id === model)?.name ?? model}</span></span></span>;

function Line({ name, sum, total }: { name: ReactNode; sum: Sum; total: number }) {
  const mine = tokensOf(sum);
  return (
    <li>
      <div>{name}</div>
      <strong className="num">{sum.silent === sum.calls ? 'Not reported' : tokens(mine)}</strong>
      <span className="bar" aria-hidden="true"><i style={{ width: `${total ? (mine / total) * 100 : 0}%` }} /></span>
      <span className="sm muted num">{count(sum.calls, 'request')}</span>
    </li>
  );
}

const spanName = ({ from, to }: Span) => (from === to ? `${dayName(from)} ${shortDate(from)}` : `${shortDate(from)} to ${shortDate(to)}`);

function Chart({ spans }: { spans: Span[] }) {
  const [at, setAt] = useState<number | null>(null);
  const most = Math.max(...spans.map((s) => s.tokens), 1);
  const shown = at === null ? undefined : spans[at];
  // About five dates fit under the bars on a phone.
  const every = Math.ceil(spans.length / 5);
  const top = spans.findIndex((s) => s.tokens === most);
  return (
    <figure className="spent" onPointerLeave={() => setAt(null)}>
      <figcaption className="sm muted num" aria-live="polite">{shown ? <><strong>{spanName(shown)}</strong> {tokens(shown.tokens)} tokens, {count(shown.calls, 'request')}</> : <>Most: {tokens(most)} on {spans[top] && spanName(spans[top])}</>}</figcaption>
      <ol>
        {spans.map((s, i) => (
          <li key={s.from} className={at === i ? 'on' : undefined} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <span className="sr">{spanName(s)}: {tokens(s.tokens)} tokens</span>
            <i aria-hidden="true" style={{ height: `${s.tokens ? Math.max(2, (s.tokens / most) * 100) : 0}%` }} />
            {(spans.length - 1 - i) % every === 0 && <b aria-hidden="true">{shortDate(s.to)}</b>}
          </li>
        ))}
      </ol>
    </figure>
  );
}
