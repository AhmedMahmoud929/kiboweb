import type { Heard } from '../contract';
import { lower } from './lower';

const WORD = /[\p{L}\p{M}\p{N}'’-]/u;

/** The sentence with the words the learner most likely said, where the microphone wrote others. */
export function mend(text: string, heard: readonly Heard[] = []): string {
  return heard.reduce((sentence, { from, to }) => {
    const small = lower(sentence);
    const wanted = lower(from);
    for (let at = small.indexOf(wanted); wanted && at >= 0; at = small.indexOf(wanted, at + 1))
      if (!WORD.test(sentence[at - 1] ?? ' ') && !WORD.test(sentence[at + from.length] ?? ' ')) return sentence.slice(0, at) + to + sentence.slice(at + from.length);
    return sentence;
  }, text);
}

/** Sounds that many learners say alike. The first of each is said with the voice, the second only with air. */
const ALIKE = [['b', 'p'], ['v', 'f']] as const;

/** The two sounds that were probably mixed up, when the words differ in one of these: "pic" for "bike". `said` is the one that was meant. */
export function mixedSounds({ from, to }: Heard): { said: string; heard: string; voiced: boolean } | null {
  const [a, b] = [lower(from), lower(to)];
  for (const [voice, air] of ALIKE)
    for (const [said, heard] of [[voice, air], [air, voice]] as const)
      if ((a.startsWith(heard) && b.startsWith(said)) || a.replaceAll(heard, said) === b.replaceAll(heard, said)) return { said, heard, voiced: said === voice };
  return null;
}
