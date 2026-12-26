'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, messageOf } from '@/lib/client/api';
import type { CardData } from '@/lib/contract';
import { Icon } from './icon';
import { Modal } from './common';

interface Option { id: string; preview: string; alt: string; source: string }

export function PhotoDialog({ id, data, onClose, onChanged }: { id: string; data: CardData; onClose: () => void; onChanged: () => void }) {
  const [page, setPage] = useState(0);
  const [options, setOptions] = useState<Option[] | null>(null);
  /** Why there are no photos to pick from; the other ways still work. */
  const [none, setNone] = useState('');
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const over = useRef(0);

  useEffect(() => {
    const stop = new AbortController();
    setOptions(null);
    api<{ options: Option[] }>('GET', `cards/${id}/photo?page=${page}`, undefined, stop.signal).then(
      ({ options: found }) => {
        // After the last page it starts again from the first.
        if (!found.length && page > 0) return setPage(0);
        setNone(found.length ? '' : 'No photos were found for this word.');
        setOptions(found);
      },
      () => {
        if (stop.signal.aborted) return;
        setNone('The photo search didn’t answer. You can still use your own photo.');
        setOptions([]);
      },
    );
    return () => stop.abort();
  }, [id, page]);

  const use = useCallback(async (body: object | Blob) => {
    setError('');
    setBusy(true);
    await api('POST', `cards/${id}/photo`, body).then(onChanged, (e: unknown) => setError(messageOf(e)));
    setBusy(false);
  }, [id, onChanged]);
  const useFile = useCallback((files: FileList | undefined | null) => {
    const [picked] = files ?? [];
    if (!picked) return;
    if (!picked.type.startsWith('image/')) return setError('That file isn’t a photo. Use a JPEG, PNG, WebP or GIF.');
    void use(picked);
  }, [use]);
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (!event.clipboardData?.files.length) return;
      event.preventDefault();
      useFile(event.clipboardData.files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [useFile]);

  const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes('Files');
  return (
    <Modal wide title={`${data.image ? 'Change' : 'Add a'} photo for “${data.term}”`} onClose={onClose}>
      <div
        onDragEnter={(e) => { if (hasFiles(e)) { over.current++; setDragging(true); } }}
        onDragLeave={() => { if (over.current && --over.current === 0) setDragging(false); }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); over.current = 0; setDragging(false); useFile(e.dataTransfer.files); }}>
        {dragging ? <div className="drop on"><Icon name="photo" />Drop the photo to use it</div> : (
          <>
            {options === null ? (
              <>
                <div className="pick" aria-busy="true">{Array.from({ length: 8 }, (_, i) => <span key={i} className="sk" style={{ aspectRatio: '3/2', borderRadius: 'var(--r-field)' }} />)}</div>
                <p className="sm muted mt-4" role="status">{page ? 'Finding 8 other photos' : 'Finding photos'}</p>
              </>
            ) : none ? <p className="sm muted mt-4">{none}</p> : (
              <div className="pick" role="group" aria-label="Photos">
                {options.map((o) => <button key={o.id} type="button" disabled={busy} aria-pressed={o.source === data.image?.page} aria-label={o.alt} onClick={() => use({ pick: o.id, page })}><img src={o.preview} alt="" /></button>)}
              </div>
            )}
            {options !== null && (
              <>
                <div className="mt-3 -ml-3.5 flex flex-wrap gap-1">
                  {!none && <Button type="button" variant="ghost" onClick={() => setPage(page + 1)}><Icon name="retry" />Find 8 others</Button>}
                  <a className={buttonVariants({ variant: 'ghost' })} href={`https://www.google.com/search?udm=2&q=${encodeURIComponent(data.term)}`} target="_blank" rel="noreferrer"><Icon name="search" />Open Google Images</a>
                </div>
                <div className="drop">
                  <Icon name="photo" /><span>Paste a photo with Ctrl V, drop it here, or</span>
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => file.current?.click()}>Choose a file</Button>
                  <input ref={file} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => useFile(e.target.files)} />
                </div>
                <form className="lnk" onSubmit={(e) => { e.preventDefault(); if (link.trim()) void use({ link: link.trim() }); }}>
                  <label className="sr" htmlFor="photo-link">Link to a photo</label>
                  <Input id="photo-link" inputMode="url" placeholder="Link to a photo" autoComplete="off" value={link} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? 'photo-error' : undefined} onChange={(e) => { setLink(e.target.value); setError(''); }} />
                  <Button variant="secondary" aria-busy={busy || undefined}>{busy && <span className="spin" />}Use link</Button>
                </form>
              </>
            )}
            {error && <p className="sm err mt-2" role="alert" id="photo-error">{error}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}
