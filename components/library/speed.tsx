'use client';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { PACE } from '@/lib/core/watching';
import { Key } from '../common';

const SLOW = 0.75;
const told = (pace: number) => `${pace}×`;

/** One key between the usual speed and the one that was used last. */
export function useSpeedKey(pace: number, onChange: (pace: number) => void): () => void {
  const last = useRef(SLOW);
  return () => {
    if (pace !== 1) last.current = pace;
    onChange(pace === 1 ? last.current : 1);
  };
}

export const SpeedSlider = ({ pace, onChange }: { pace: number; onChange: (pace: number) => void }) => (
  <div className="opt pace">
    <span>Speed</span>
    <Slider aria-label="Speed" aria-valuetext={told(pace)} value={[pace]} min={PACE.min} max={PACE.max} step={PACE.step} onValueChange={([to]) => onChange(Math.round((to ?? 1) * 100) / 100)} />
    <output className="num">{told(pace)}</output>
    <Button type="button" variant="ghost" disabled={pace === 1} onClick={() => onChange(1)}>Reset</Button>
  </div>
);

/** The speed beside the other buttons of the player. */
export const Speed = ({ pace, onChange, disabled }: { pace: number; onChange: (pace: number) => void; disabled: boolean }) => (
  <Popover>
    <PopoverTrigger asChild><Button type="button" variant="ghost" disabled={disabled} aria-label={`Speed, ${told(pace)}`}>Speed<span className="num">{told(pace)}</span><Key>S</Key></Button></PopoverTrigger>
    <PopoverContent aria-label="Speed" side="bottom" align="start" className="options"><SpeedSlider pace={pace} onChange={onChange} /></PopoverContent>
  </Popover>
);
