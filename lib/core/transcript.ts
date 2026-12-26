const TIME = String.raw`(?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?`;
/** YouTube says the time in words as well, for screen readers. */
const SPOKEN = String.raw`\d+ (?:hours?|minutes?|seconds?)(?:,? \d+ (?:minutes?|seconds?))*`;
const START = new RegExp(`^(?:[[(]?${TIME}[\\])]?(?:\\s+${SPOKEN})?(?=\\s|$)|${SPOKEN}$)`);

/** Leaves only what was said: no times, numbers of subtitles, tags or [Music]. Works for .srt, .vtt and what YouTube shows as a transcript. */
export function cleanTranscript(text: string): string {
  const lines = text.normalize('NFC').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim());
  const isCue = (line: string | undefined) => Boolean(line?.includes('-->'));
  return lines
    .filter((line, i) => !isCue(line) && !/^(WEBVTT|NOTE|STYLE|Kind:|Language:)/.test(line) && !(/^[\w-]+$/.test(line) && isCue(lines[i + 1])))
    .map((line) => line
      .replace(START, '').trim()
      .replace(/<[^>]*>/g, '')
      .replace(/[[(](music|applause|laughter|cheering|cheers|silence|inaudible)[^\])]*[\])]|♪/gi, '')
      .replace(/^(>>|-)\s*/, '').trim())
    // Subtitles that roll up repeat the line before.
    .filter((line, i, all) => line !== all[i - 1] || !line)
    .join('\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}
