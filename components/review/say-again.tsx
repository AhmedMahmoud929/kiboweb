'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useKeys } from '@/lib/client/use-keys';
import type { Learning } from '@/lib/languages';
import { Key, Trouble } from '../common';
import { Icon } from '../icon';
import { Listening } from './listening';
import { ONE_SENTENCE, SPEECH, useSpeech, type SpeechTrouble } from './use-speech';

type State = { at: 'rest' } | { at: 'listening' } | { at: 'nothing' } | { at: 'said'; said: string; right: boolean } | { at: 'trouble'; trouble: SpeechTrouble };

/** What to do about it here, where there is no field to type in. */
const FIXES: Record<SpeechTrouble, string> = {
  blocked: 'Click the icon at the left of the address bar, allow Microphone, then try again.',
  unsupported: 'Open KiboWeb in Chrome or Edge to speak.',
  offline: 'The browser needs the internet to turn speech into text. Connect, then try again.',
  'no-service': 'Open KiboWeb in Chrome to speak. If this is Chrome, a VPN, firewall or blocker may be stopping it.',
  'no-microphone': 'Connect one, then try again.',
};

/** Says the repaired sentence once more, for its own sake: the grade stays as it is. While it listens it has the keys, which `onListening` tells. */
export function SayAgain({ learning, isRight, onListening, onRight, enough, quiet = false }: { onRight?: () => void; /** Ends the listening at once. */ enough?: (said: string) => boolean; /** Without its shortcut: for a page with several of them. */ quiet?: boolean; learning: Learning; isRight: (said: string) => boolean; onListening: (on: boolean) => void }) {
  const [state, setState] = useState<State>({ at: 'rest' });
  const listening = state.at === 'listening';
  const mute = state.at === 'trouble' && state.trouble === 'unsupported';
  const settle = (next: State) => { setState(next); onListening(false); };
  const { transcript, quiet: pause, start, stop, cancel } = useSpeech(learning, {
    onText: (said) => { const right = isRight(said); settle({ at: 'said', said, right }); if (right) onRight?.(); },
    onNothing: () => settle({ at: 'nothing' }),
    onTrouble: (trouble) => settle({ at: 'trouble', trouble }),
  }, { ...ONE_SENTENCE, enough });
  const listen = () => { setState({ at: 'listening' }); onListening(true); start(); };
  const leave = () => { cancel(); settle({ at: 'rest' }); };
  const usable = Boolean(transcript.sure || transcript.rest);
  useKeys(listening ? { Escape: leave, Enter: () => usable && stop() } : { KeyA: !mute && !quiet && listen });
  if (listening)
    return (
      <>
        <Listening transcript={transcript} learning={learning} quiet={pause} />
        <div className="acts">
          <Button type="button" variant="secondary" size="lg" onClick={leave}>Cancel<Key>Esc</Key></Button>
          <Button type="button" size="lg" disabled={!usable} onClick={stop}>Stop<Key>Enter</Key></Button>
        </div>
      </>
    );
  return (
    <div className="once">
      {state.at === 'trouble' && <Trouble title={SPEECH[state.trouble].title} fix={`${FIXES[state.trouble]} Or go on without it.`} />}
      {!mute && <Button type="button" variant="secondary" onClick={listen}><Icon name="mic" />{state.at === 'rest' ? 'Say it again' : state.at === 'trouble' ? 'Try again' : 'Once more'}{!quiet && <Key>A</Key>}</Button>}
      <p role="status">
        {state.at === 'said' && (state.right ? <b><Icon name="check" />That’s it</b> : <><b>Almost.</b> Heard: <span lang={learning} dir="ltr">{state.said}</span></>)}
        {state.at === 'nothing' && 'Nothing was heard.'}
      </p>
    </div>
  );
}
