import type { ReactNode } from 'react';
import { Icon, type IconName } from '../icon';

export type Tone = 'cards' | 'talk' | 'story' | 'structure' | 'watch' | 'trouble';

/** Something else to do today: a picture in the colour of its kind, and one way in. The first link or button opens it from anywhere on the card. */
export const Door = ({ tone, icon, label, art, title, lang, children, action }: { tone: Tone; icon: IconName; label: string; art: ReactNode; title: ReactNode; lang?: string; children?: ReactNode; action: ReactNode }) => (
  <article className="door" data-tone={tone}>
    <div className="view">{art}<span className="sort"><Icon name={icon} />{label}</span></div>
    <div className="told"><h2 lang={lang}>{title}</h2>{children && <p className="sm muted">{children}</p>}</div>
    {action && <div className="way">{action}</div>}
  </article>
);

/** A photo that fills the view, over a drawing that shows when there is no photo or it doesn't load. */
export const Photo = ({ src, drawing }: { src: string | null; drawing: string }) => (
  <>
    <img className="drawn" src={drawing} alt="" />
    {src && <img className="full" src={src} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}
  </>
);

const HELD = 3;

/** New cards in a hand: each with its photo and its word. */
export function Fan({ cards }: { cards: { id: string; word: string; lang: string; photo: string | null }[] }) {
  // Cards with a photo are shown first.
  const held = cards.toSorted((a, b) => Number(!a.photo) - Number(!b.photo)).slice(0, HELD);
  return (
    <div className="fan" aria-hidden="true">
      {held.map(({ id, word, lang, photo }) => (
        <span key={id} className="snap"><span>{word.slice(0, 1)}{photo && <img src={photo} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} />}</span><b lang={lang} dir="auto">{word}</b></span>
      ))}
    </div>
  );
}
