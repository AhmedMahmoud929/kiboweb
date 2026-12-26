'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { LEARNING_INFO, type Learning } from '@/lib/languages';
import type { Transcript } from './use-speech';

/** Five bars that follow the microphone, or the sound that is given. Without its level they move on their own, as in the style sheet. */
export function Bars({ sound }: { sound?: MediaStream }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !navigator.mediaDevices) return;
    let stopped = false;
    let end = () => {};
    (sound ? Promise.resolve(sound) : navigator.mediaDevices.getUserMedia({ audio: true })).then((stream) => {
      const context = new AudioContext();
      end = () => { if (!sound) stream.getTracks().forEach((t) => t.stop()); void context.close(); };
      if (stopped) return end();
      const analyser = context.createAnalyser();
      analyser.fftSize = 64;
      context.createMediaStreamSource(stream).connect(analyser);
      const levels = new Uint8Array(analyser.frequencyBinCount);
      const draw = () => {
        if (stopped || !box.current) return;
        analyser.getByteFrequencyData(levels);
        [...box.current.children].forEach((bar, i) => {
          (bar as HTMLElement).style.cssText = `animation:none;transform:scaleY(${Math.max(0.35, (levels[1 + i * 2] ?? 0) / 220).toFixed(2)})`;
        });
        requestAnimationFrame(draw);
      };
      draw();
    }, () => {});
    return () => { stopped = true; end(); };
  }, [sound]);
  return <span className="lv" aria-hidden="true" ref={box}><i /><i /><i /><i /><i /></span>;
}

export function Listening({ transcript: { sure, rest }, learning, quiet, hint, ending = 'Checking' }: { /** What happens when the pause ends. */ ending?: string; transcript: Transcript; learning: Learning; /** A pause that is about to end the listening is shown. */ quiet?: 'slow' | 'ending' | null; /** Shown when the first word takes long. */ hint?: ReactNode }) {
  return (
    <>
      <p className={sure || rest ? 'write' : 'write muted'} style={{ borderColor: 'var(--green)' }} aria-live="polite" lang={learning} dir="ltr">
        {sure || rest ? <>{sure} <span className="muted">{rest}</span></> : 'Say your sentence'}
      </p>
      {quiet === 'ending' && <div className="drain" aria-hidden="true"><i /></div>}
      <p className="live"><Bars />{quiet === 'ending' ? `${ending}. Say more to go on.` : quiet === 'slow' ? <>Take your time.{hint && <> {hint}</>}</> : `Listening. Speak in ${LEARNING_INFO[learning].name}.`}</p>
    </>
  );
}
