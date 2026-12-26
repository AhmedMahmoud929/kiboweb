'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { api, messageOf } from '@/lib/client/api';
import { count } from '@/lib/client/format';
import type { Batch } from '@/lib/contract';
import { Trouble } from './common';
import { Icon } from './icon';
import { useShell } from './shell';

/** The search for pictures. It starts by itself; the button is for a search that stopped, and for changing drawings into photos. */
export function FindPhotos() {
  const router = useRouter();
  const { batch: { photos: { missing, drawn, total, found, drew, problem, left } }, setBatch, toast } = useShell();
  // The result is told only to someone who saw the search.
  const [seen, setSeen] = useState(false);
  useEffect(() => { if (left) setSeen(true); }, [left]);
  useEffect(() => { if (seen) router.refresh(); }, [seen, left, router]);
  const find = () => api<Batch>('POST', 'batch', { do: 'photos' }).then(setBatch, (e: unknown) => toast(messageOf(e)));
  if (left) return <p className="find" role="status"><span className="spin" /><span>Finding photos, {total - left} of {total} done</span></p>;
  const added = [found > drew && `${count(found - drew, 'photo')} added.`, drew && `${count(drew, 'drawing')} made where no photo fits.`].filter(Boolean).join(' ');
  const result = seen && !problem ? added || 'No better photo was found.' : '';
  if (!missing && !drawn) return result && <p className="find" role="status"><Icon name="check" /><span>{result}</span></p>;
  const lack = missing ? `${missing === 1 ? '1 card has' : `${missing} cards have`} no picture.` : result && drew ? '' : `${drawn === 1 ? '1 card has' : `${drawn} cards have`} a drawing in place of a photo.`;
  return (
    <>
      {problem && <Trouble {...problem} />}
      <div className="find">
        <p className="sm muted" role="status">{result} {lack}</p>
        <Button type="button" variant="ghost" className="-mr-3.5" onClick={find}><Icon name="photo" />{result || problem ? 'Look again' : 'Look for photos'}</Button>
      </div>
    </>
  );
}
