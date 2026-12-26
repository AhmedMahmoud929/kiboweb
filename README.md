# KiboWeb

A small local website for learning words with spaced repetition. It gives you a situation in your language, you answer with your own sentence using the word, and AI corrects it. It teaches English, German, French, Spanish and Italian, and explains in Egyptian or Standard Arabic or in any of those. Your words stay on your computer.

Under Structures you give the link of a YouTube video with captions, or paste a transcript or any text. It finds the sentence structures worth learning (“The thing about … is that …”), you practise them with your own sentences, and add the ones you want to your cards.

Under Speak you play a scene with the AI (it has your own words in it), talk alone against the clock, or write something. Nobody corrects you while you talk; the feedback comes at the end, then you do it once more. Your mistakes come back on later days as sentences to say right.

Stories open after 15 reviewed words. Every day the AI writes a short story, or the next chapter of one, with the words you are learning and the ones you got wrong. A few questions follow. They never change your reviews.

A card you answer right 3 times in a row, without “Hard”, gets new situations for the same word, so you remember the word and not the sentence. AI usage shows how many tokens your AI has used, and for what.

Under Library are the episodes of BBC 6 Minute English and TED-Ed: you watch them in YouTube's own player with the text beside them, answer questions, and repeat sentences aloud.

![The streak, the goals of the day and the hours of study](docs/images/today.jpg)

It is made for one person on one computer: there is no account and no server of ours. The interface is in English.

## Run it

Needs Node.js 22.13 or newer, and one AI. The first run asks which one to use:

- **An API key** from Anthropic, OpenAI, Gemini, xAI or OpenRouter. Choose this one if you are not sure.
- A program you installed and signed in to yourself: Claude Code, Codex, Grok Build or Antigravity. KiboWeb starts the unmodified program on your computer and never sees your login. Your use of it counts towards your own plan and falls under its provider's terms; read [Services it uses](#services-it-uses) first.

Grok Build and Antigravity cannot look at photos here, so they choose them by their tags.

```sh
git clone https://github.com/AhmedMahmoud929/kiboweb.git
cd kiboweb
npm install
npm run dev        # http://127.0.0.1:4600
```

Photos are better with a free [Pixabay key](https://pixabay.com/api/docs/). Add it during the setup or in Settings, or copy `.env.example` to `.env`.

Speaking an answer works in Chrome and Edge. The browser sends the sound to Google or Microsoft to turn it into text; KiboWeb does not store it.

Words, photos, settings and any keys saved in Settings are in `data/`. Back up that folder; never publish it.

## The widget on the desktop

`widget/app/KiboWeb.exe` is a small window for Windows 10 and 11 with the streak, the goals of the day and a word to remember. It starts KiboWeb when it is not running, opens with Windows, and has its options under the right button of the mouse and beside the clock. The words in it are never graded, and time spent looking at it is not counted as study.

It shows the page `/widget`, so most changes need no new program. After a change in `widget/src`, with the .NET SDK, close the widget and run:

```sh
dotnet build widget/src/KiboWeb.csproj -c Release -o widget/app
```

It keeps its settings in `%LOCALAPPDATA%\KiboWeb widget`.

## Where things are

| Path | What |
|---|---|
| `lib/contract.ts` | Types shared by the server and the pages |
| `lib/core/` | Making cards, checking answers, hints, scheduling (FSRS) |
| `lib/languages.ts` | The languages it teaches and explains in; a new one is one entry here |
| `lib/ai/` | The AI services. `program.ts` starts the installed programs, `api.ts` calls the ones with a key |
| `lib/store.ts`, `lib/days.ts` | The SQLite file, reviews, study time |
| `lib/game-store.ts`, `lib/core/streak.ts`, `lib/core/goals.ts` | The streak and its freezes, the tasks of the day, the badges |
| `lib/maker.ts` | Makes waiting cards in the background, four at a time |
| `lib/talks.ts`, `lib/talk-store.ts`, `lib/core/talk*.ts` | Speaking and writing: scenes, the partner's lines, feedback, and the mistakes to say right |
| `lib/structures.ts`, `lib/structure-store.ts` | Finds structures in a text and explains them in the background; where they are kept |
| `app/(main)/`, `app/review`, `app/practice`, `app/welcome` | The pages. They read the store directly |
| `components/ui/` | shadcn components, wearing the design's CSS |
| `components/` | What the pages show, one folder per area |
| `app/styles/` | The design's own CSS, one file per area. Colours and sizes are in `tokens.css` |
| `lib/client/` | Browser only: requests, keyboard, voice, study clock |
| `app/widget`, `components/widget`, `lib/widget.ts`, `widget/` | The widget on the desktop: its page, what it shows, and the Windows program around it |
| `app/api/` | The routes the pages call |
| `proxy.ts` | Refuses requests from other websites |

```sh
npm test
npm run typecheck
npm run build && npm start
```

## Services it uses

No lesson, transcript, photo or key is in this repository. The app fetches what you ask for, to your computer, when you ask for it. Some of the places it asks are not published services, so they can change or refuse at any time:

- **YouTube captions and lists** come from the addresses YouTube's own apps use, not from its official API. When they refuse, paste the transcript instead.
- **BBC 6 Minute English and TED-Ed** texts belong to the BBC and TED. TED's [terms](https://ted.com/about/our-organization/our-policies-terms/ted-com-terms-of-use) limit automated collection and use with AI, and allow personal and educational use under CC BY-NC-ND. Do not republish what the library fetches. KiboWeb is not connected to either.
- **AI programs on your own plan.** Anthropic [asks developers](https://code.claude.com/docs/en/legal-and-compliance) to use API keys, and does not let an app route requests through a plan on behalf of its users; it does let you sign in to the unmodified Claude Code yourself. Whether a tool like this one fits is not something Anthropic has confirmed to us, and we have not confirmed it with OpenAI, xAI or Google either. An API key avoids the question.
- **Photos** come from Pixabay, Pexels, Wikimedia Commons and Openverse, each with its own license.

## Security

It listens on `127.0.0.1` only and refuses requests from other websites. Do not put it on a public address: it has no sign-in. Keys saved in Settings are kept as they are in `data/`.

## License

[AGPL-3.0](LICENSE), copyright (C) 2026 AhmedMahmoud929. You may use, change and share it; if you share a changed version or run one as a service for others, share its source too. The parts made by others, and the KiboWeb name and logo, are in [THIRD_PARTY.md](THIRD_PARTY.md).
