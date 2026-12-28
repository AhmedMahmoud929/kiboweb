'use client';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Slider } from '@/components/ui/slider';
import { Icon, type IconName } from '../icon';

const FULL = 100;
const QUIET = 50;
const iconOf = (volume: number): IconName => (volume === 0 ? 'mute' : volume <= QUIET ? 'low' : 'sound');

/** How loud the song is, from 0 to 100. Other sounds of KiboWeb and of the computer stay as they are. */
export function Volume({ volume, onChange }: { volume: number; onChange: (volume: number) => void }) {
  const last = useRef(FULL);
  const set = (to: number) => {
    if (volume > 0) last.current = volume;
    onChange(to);
  };
  const told = volume === 0 ? 'muted' : `${volume}%`;
  return (
    <Popover>
      <PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="volume" aria-label={`Volume, ${told}`} title="Volume (↑ ↓)"><Icon name={iconOf(volume)} /></Button></PopoverTrigger>
      <PopoverContent aria-label="Volume" side="top" className="loud">
        <Button type="button" variant="ghost" size="icon" aria-label={volume ? 'Mute' : 'Unmute'} title={volume ? 'Mute' : 'Unmute'} onClick={() => set(volume ? 0 : last.current)}><Icon name={iconOf(volume)} /></Button>
        <Slider aria-label="Volume" aria-valuetext={told} value={[volume]} max={FULL} step={1} onValueChange={([to]) => set(to ?? FULL)} />
        <output className="num">{volume}%</output>
      </PopoverContent>
    </Popover>
  );
}
