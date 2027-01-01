<p align="center"><img src="public/logo.svg" width="96" alt=""></p>
<h1 align="center">KiboWeb</h1>
<p align="center">Learn words by using them. You get a question, you answer with a sentence of your own, and AI corrects it.<br>Free, open source, and your words stay on your computer.</p>
<p align="center"><a href="#run-it">Run it</a> · <a href="#the-features">Features</a> · <a href="#services-it-uses">Services it uses</a> · <a href="LICENSE">AGPL-3.0</a></p>

![Today: the reviews that are due, the streak, the goals of the day and the hours of study](docs/images/today-full.webp)

KiboWeb is a small website that runs on your own computer. It teaches **English, German, French, Spanish, Italian and Turkish**, and explains in Egyptian or Standard Arabic, in any of those six, or in the language you are learning itself. It is made for one person: there is no account and no server of ours. The interface is in English.

## The features

| | |
|---|---|
| **Words** | [Setup](#setup) · [Today](#today) · [Adding words](#adding-words) · [My words](#my-words) · [Review](#review) |
| **Using the language** | [Speak and write](#speak-and-write) · [Library](#library) · [Studio](#studio) · [Structures](#structures) · [Stories](#stories) |
| **Keeping at it** | [Streak, goals and badges](#streak-goals-and-badges) · [Progress](#progress) |
| **Making it yours** | [Languages](#languages) · [Settings and AI](#settings-and-ai) · [Back up and restore](#back-up-and-restore) · [Dark mode and phones](#dark-mode-and-phones) |

The pictures show sample words and progress. The episodes opened in the Library pictures are made up, and so is the German list; drawings stand in for the videos and covers. The songs in the Studio pictures and their lyrics are made up too.

### Setup

The first run asks a few short questions: which language, your level, where you want to get and how many hours you have for it, which AI, and your first words. Kibo, the cat of the logo, answers every choice. You can start it again from Settings.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/welcome-1.webp" alt="The first page"><br>What it does, with an example of each part.</td>
<td width="50%" valign="top"><img src="docs/images/welcome-2.webp" alt="Choosing a language"><br>Kibo travels to the language you choose. Below, how a card will look.</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/welcome-3.webp" alt="Choosing a level"><br>Choose the last sentence you understand, and Kibo tells you what comes next.</td>
<td width="50%" valign="top"><img src="docs/images/welcome-5.webp" alt="Choosing an AI"><br>Each one says what it costs. Gemini works with a free key.</td>
</tr>
</table>

### Today

The page you open every day, shown at the top of this README. One button starts the reviews that are due, or continues what you began. Beside it are the cards of today, counted as in Anki: New (never reviewed), Learn (forgotten the last time) and Due (the other reviews). Below it are the streak, the goals of the day, the episode or story you left half way, your next badges and a box to add words quickly.

The pyramid is your hours goal: one square is one hour, and it fills from the bottom as you study. Only study counts: reviews, speaking, an open episode, song, story, structure or word, and checking new cards. Choosing from a list doesn't, such as the library, and neither do adding words, Today, Progress, AI usage and Settings. The end of a session, waiting for the AI and changing a card don't count either. The clock stops after a minute without a touch. On a story or the text of an episode it waits longer, about as long as the words on the screen take to read. Hours outside KiboWeb count too. Log a film, a book, a lesson or a conversation and it joins the same pyramid.

![Logging half an hour of watching](docs/images/log-study.webp)

A small counter stays on every page and says how much you studied today, out of the time you planned for a day, and how many of your goal's hours you have done. It moves while time is counted and turns grey while it isn't. Click it to see what is left, or drag it anywhere.

![A review, with the counter of today's study in the corner](docs/images/study-counter.webp)

### Adding words

Paste up to 50 words or phrases, one per line. For each one the AI writes a card: what it means, an example, and three small questions that need the word.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/add-words.webp" alt="The page for adding words"><br>Paste a list, from anywhere.</td>
<td width="50%" valign="top"><img src="docs/images/add-progress.webp" alt="Cards being made"><br>Cards are made in the background, so you can leave the page.</td>
</tr>
</table>

You read the cards before they join your words, and can change anything that looks wrong. My words shows the ones that still wait for you, also those you added from a story or a video. A green, yellow or red label on each one says whether the word is worth learning. When people hardly say it any more, one button makes the card for the word they say instead.

![Checking new cards, each with its example, its photo and whether it is worth learning](docs/images/add-check.webp)

![My words, with three added words above the list that still need a check](docs/images/words-waiting.webp)

A word you meet while doing something else can be noted for later. On Windows, KiboWeb puts an icon by the clock: click it or press Ctrl+Alt+K, write the word, press Enter. This works while KiboWeb is closed, and asks no AI. The noted words wait in My words as a checklist: tick the ones you want, and their cards are made.

![My words, with a checklist of four noted words above the list](docs/images/words-noted.webp)

Every card gets a picture. It looks for a photo in Pixabay and Pexels if you added their free keys, then in Wikimedia Commons and Openverse. When no photo fits, it draws one with emoji. When a card gets new questions, each of them gets its own picture too, unless you chose the photo yourself.

### My words

Everything you are learning, as a list or as a grid of pictures. Search in either language, and filter by when the word is due, its level, its type or its topic. Each type of word has its own color.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/words-list.webp" alt="My words as a list"><br>List</td>
<td width="50%" valign="top"><img src="docs/images/words-grid.webp" alt="My words as a grid of photos"><br>Grid</td>
</tr>
</table>

Each word has its own page: the example, its questions, every sentence you said with it, when it comes back, and facts such as its level and how common it is. Here you can also edit it, change its photo, pause it or practise it now.

![The page of the word refund](docs/images/word-page.webp)

Tap any word in a sentence to see what it means there and add it to your cards. When the word is part of an expression, that is offered too: "cold" in *I'm over my cold* also gives you *be over a cold*. Or drag over several words, up to a whole sentence, and add all of them as one card. What you add turns purple in every text until its first review. The small icon after a sentence translates all of it.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/word-popover.webp" alt="The meaning of a tapped word, and that it is not worth learning"><br>Tap a word: what it means, whether people really say it, and what they say instead when they don’t.</td>
<td width="50%" valign="top"><img src="docs/images/translation.webp" alt="The translation of a sentence"><br>Translate the sentence</td>
</tr>
</table>

![The meaning of cold, and the expression it stands in: be over a cold. A word added before is purple](docs/images/phrase.webp)

### Review

You see a question, not a word: *the meeting is tomorrow, the client wants Monday, tell your manager.* You type or say your own sentence with the hidden word.

![A situation waiting for a sentence](docs/images/review.webp)

**Four kinds of questions**, because not every word lives in a conversation. The AI picks the ones that suit the word, and a word comes back in more than one kind:

- **Situation:** say something to someone. For everyday speech and expressions.
- **Tell what happened:** something from your own life. Whatever you tell is right, and only the language is checked.
- **Write:** a line of a report, an email or an essay. For formal and academic words.
- **Translate:** a sentence whose exact meaning matters. About one question in four, so that you don't learn to think in your own language first.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/images/review-tell.webp" alt="A question about something that happened to you"><br>Tell what happened</td>
<td width="33%" valign="top"><img src="docs/images/review-write.webp" alt="A question that asks for a line of an email"><br>Write</td>
<td width="33%" valign="top"><img src="docs/images/review-translate.webp" alt="A sentence to translate"><br>Translate</td>
</tr>
</table>

**Hints** come one at a time, from the smallest help to the biggest: what the word means, a few helper words, its first letters, then how the sentence can start.

![Three hints are open](docs/images/review-hints.webp)

**Any correct sentence is accepted**, not only the one on the card. When something is wrong, you see what to fix and why, up to three things at a time. A word the microphone got wrong is not counted against you. After every answer you also see how a native speaker would say the same thing. Then you can answer the card again from the start; the grade stays with your first try.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/review-fix.webp" alt="Two small fixes with their reasons"><br>What was wrong is red, what is right is green, and each fix has its reason</td>
<td width="50%" valign="top"><img src="docs/images/review-right.webp" alt="A correct answer"><br>Correct. You choose how hard it was, and each button says when the word returns.</td>
</tr>
</table>

**Ask about the card** in a chat beside it (Ctrl K): whether the word is natural in this situation, how it differs from a similar one, why your sentence was corrected, or more examples. Ask in any language. Before you answer, it can explain the situation or give a small clue, but it keeps the word and the answer to itself. The chats are not saved after the session.

![A chat about the word postpone, beside its card](docs/images/review-ask.webp)

**Give up** when you really don't know it. You see the answer, it counts as forgotten, and the card comes once more at the end of the session. **Skip** leaves a card for later without saving anything, and the last grade can be undone. At the top, New, Learn and Due count what is left after each card, and a line marks the kind of the one on the screen.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/review-give-up.webp" alt="The answer after giving up"><br>Give up shows the word, its meaning and an answer.</td>
<td width="50%" valign="top"><img src="docs/images/session-end.webp" alt="The end of a session"><br>The end: what to look at again, and your goals.</td>
</tr>
</table>

**A daily limit** keeps a long list from piling up: 20 new words and 200 reviews a day to begin with, set for each language in Settings. Reviews go first, and the rest wait for the next days.

![The daily limits in Settings](docs/images/limits-settings.webp)

When the day's share is done and you want more, one button adds a few for today only.

![Today after the limit was reached, with a button for more reviews](docs/images/limit-done.webp)

- Words come back just before you are likely to forget them, using the [FSRS](https://github.com/open-spaced-repetition/ts-fsrs) schedule.
- After 3 right answers in a row, not graded Hard, the word gets **new questions**, so you remember the word and not the sentence.
- Speaking works in Chrome and Edge. A pause does not cut you off.
- Everything has a key on the keyboard, written on its button.

### Speak and write

Scenes made for you, with your own words in them. You can also describe something you need to say, like a job interview or a hard message, and practise that.

![The Speak page: the next scene, the score so far, and what is to do and done](docs/images/speak.webp)

**A conversation.** You get a place, a person and three things to achieve. The AI plays the other person and talks back. Nobody corrects you while you talk. People differ: one is blunt, one is chatty, one hides behind the rules, and each has a voice of their own.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/speak-scene.webp" alt="The scene before it starts"><br>The scene and its three goals</td>
<td width="50%" valign="top"><img src="docs/images/speak-chat.webp" alt="A conversation with a shop assistant"><br>The conversation, by voice or by typing</td>
</tr>
</table>

**What the microphone writes is tidied.** "Uh, I I want, no sorry, I need" becomes "I need". A word that was clearly heard wrong is put right from the conversation. Your mistakes stay as they are, because you learn from them later. *What was said* can show the line as the microphone wrote it.

**The feedback comes at the end**: what you achieved, a few mistakes worth repairing, and what people would really say. Say each one right, then play the scene again.

![Feedback after the conversation](docs/images/speak-feedback.webp)

**A score out of 100**, as a strict examiner would give it: getting it done, grammar, vocabulary, fluency and sounding natural, each with its reason, and the one thing that would raise it most. The scale is the same at every level, so 50 is about B1 and 65 about B2. Many mistakes, goals you missed and very short talks limit it, whatever the AI thinks. Pronunciation is not marked: only the words are heard.

![The score with the reason for each mark](docs/images/speak-score.webp)

After it you also get the **ideal conversation**: the same scene as it should have gone, with what you said under each line and why the other way works better. **Report** copies everything (what was said, the mistakes, the ideal version) or saves it as a Markdown file, for your notes or another AI. A tapped word brings its whole phrasal verb, and the sentence structure around it.

![The ideal conversation, with what was said under each line](docs/images/speak-ideal.webp)

**Talk alone.** Answer the same question three times, each time in less time. It is a known way to become more fluent.

![Talking alone about a day that went wrong](docs/images/tell-intro.webp)

**Write.** Answer a message or write a short text, get feedback, then write it better yourself. *Check my text* does the same for anything you already wrote.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/write.webp" alt="Writing an answer to a message"><br>Write</td>
<td width="50%" valign="top"><img src="docs/images/write-feedback.webp" alt="Feedback on the text"><br>Feedback, then a second version</td>
</tr>
</table>

**Your mistakes come back.** From the next day on, you see your old sentence and say it right. After three right answers on different days it is gone.

![An old mistake to say right](docs/images/fixes.webp)

### Library

Ready episodes to hear and read together. Each language shows its own sources:

| | Sources |
| --- | --- |
| **English** | BBC 6 Minute English, TED-Ed, Listening Time, Shows (Friends, Adventure Time, Peppa Pig, Bluey) |
| **German** | Slow German, Immer wieder Deutsch, Deutsch sprechen und verstehen |
| **French** | Escargot |
| **Spanish** | Español Intermedio, Español Avanzado |
| **Italian** | Podcast Italiano Principiante, Italiano ON-Air |
| **Turkish** | Fluent Fiction, News in Simple Turkish |

Videos play in YouTube's own player, podcasts from their makers' own files. Shows lists official clips and episodes from each series' own YouTube channel, and you can filter by the show. Where the text has times, it follows the voice; tap a line to hear it, or a word to learn it. An episode longer than 12 minutes comes in parts of about six, and goes on where you stopped.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/library.webp" alt="The library"><br>Search and filter by topic</td>
<td width="50%" valign="top"><img src="docs/images/episode.webp" alt="An episode with its text beside it"><br>The video with its text</td>
</tr>
</table>

**What you did with each one** is kept. *Your episodes* lists the ones you finished, each with five steps: finished, questions, words, structures and shadowing. Filter it by what is still missing, such as the ones you have not shadowed yet. Open one to see the words you added from it, its structures, how many sentences you shadowed and the lines you starred. *I finished it* and *I shadowed it* can also be ticked by hand.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/your-episodes.webp" alt="Finished episodes, each with its five steps"><br>What you finished, and what you did with it</td>
<td width="50%" valign="top"><img src="docs/images/episode-record.webp" alt="The words and structures taken from one episode"><br>What you took from one episode</td>
</tr>
</table>

**Podcasts** have a player of their own, with the parts of a long episode under it.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/library-german.webp" alt="The library while learning German"><br>The library for German</td>
<td width="50%" valign="top"><img src="docs/images/podcast.webp" alt="A German podcast episode with its text beside it"><br>A podcast with its text</td>
</tr>
</table>

**One by one** shows a single sentence at a time. You choose the speed on a slider, from 0.5× to 1.5×, whether to work with sentences or short parts, and whether it stops or repeats after each one. The translation can stand under every sentence by itself: turn it on in *Options*, or press T.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/episode-one.webp" alt="One sentence under the video"><br>One sentence at a time</td>
<td width="50%" valign="top"><img src="docs/images/episode-options.webp" alt="The options of an episode"><br>Its options</td>
</tr>
</table>

**Shadowing** is one button. You listen, hear it echo in your head, say it, then hear yourself next to the original. Your voice is never saved or sent, and there is no score.

Everything you may want to do with a sentence is right under it. *Again* starts it over, *Just say it* skips the listening, and *Next* goes to the next sentence and shadows it. *Slower* and *Repeat* are one press each, and *Auto next* goes through the sentences without a touch. Each has its own key.

![The four steps of shadowing](docs/images/shadowing.webp)

**Questions** at the end check what you understood. In an episode you finished, a button at the top takes you straight to them. *Find its structures* sends the text of the episode to Structures.

**I don't know** shows you the answer where it is said: the video plays just that moment, with its sentences below and a short explanation. After a wrong answer, *Show me where* does the same. An episode whose text has no times shows the sentences and the explanation.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/episode-question.webp" alt="A question about the episode"><br>A question</td>
<td width="50%" valign="top"><img src="docs/images/episode-answer.webp" alt="The moment of the video that answers the question, its sentences and an explanation"><br>Where the answer is said</td>
</tr>
</table>

### Studio

Learn from songs you love, with the music taken out. Drop a song file you have, and the Studio finds its lyrics, keeps only the voice, and follows it line by line.

![The Studio with six songs](docs/images/studio.webp)

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/song-new.webp" alt="Adding a song: its name, artist and lyrics"><br>The lyrics are found by the name</td>
<td width="50%" valign="top"><img src="docs/images/song.webp" alt="A song, one line at a time, in the colour of its cover"><br>One line at a time, in the colour of its cover</td>
</tr>
</table>

- **Voice only** or **With music**: switch at any moment, and it goes on from the same place. The speaker button beside it turns the song up or down (or press ↑ and ↓).
- *One by one* (with the translation under each line, if you like), shadowing, starred lines and *Find its structures* work as in the Library.
- Following line by line needs lyrics with times. When a song has none, *Find lyrics with times* looks again, and *Change the name* in **⋯** helps when the song and its artist were mixed up.
- When the lyrics run ahead of the voice, open **⋯** and choose *Move the lyrics in time*. Each press moves them by a quarter of a second.
- **Covers** come from the song file. When it has none, KiboWeb looks for the album's. *Change the cover* shows others, or takes a picture of your own.
- **No file?** Paste a YouTube link. KiboWeb reads the song's name from the video and finds the lyrics. The song plays in YouTube's own player with the lyrics beside it, and the music stays in.

The music is taken out in your browser, on your computer; the song is not sent anywhere. The first time you press *Take the music out*, KiboWeb downloads the tool for that (98 MB). A graphics card makes it much faster. Without one it still works, but takes longer than the song itself.

### Structures

Some things are not words but shapes: *"The thing about … is that …"*. Give the link of a YouTube video with captions, or paste any text, and KiboWeb finds the sentence structures worth learning in it. Each one has its level and a label: *Worth learning*, *Just understand* or *Don’t bother*, with the reason and what people say instead.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/structures-paste.webp" alt="Pasting a link or a text"><br>A link or a text</td>
<td width="50%" valign="top"><img src="docs/images/structures-text.webp" alt="The structures found in a text"><br>What it found</td>
</tr>
</table>

Each one is explained: when people use it, what goes in the gaps, and the usual mistakes.

![The explanation of one structure](docs/images/structures-lesson.webp)

Then you practise it: hear it, finish a sentence, and make your own. The ones you like join your cards and come back in Review.

<table>
<tr>
<td width="33%" valign="top"><img src="docs/images/structures-hear.webp" alt="Hearing a structure"><br>Hear it</td>
<td width="33%" valign="top"><img src="docs/images/structures-fix.webp" alt="A correction in practice"><br>Make your own</td>
<td width="33%" valign="top"><img src="docs/images/structures-end.webp" alt="The end of the practice"><br>Keep it</td>
</tr>
</table>

### Stories

Once you have reviewed 15 words, on at least two days, stories open. Every day the AI writes a short story, or the next chapter of one, using the words you are learning and the ones you got wrong. You choose the kinds you enjoy. Each story gets a cover of its own, drawn by the AI from the story's opening, so it gives nothing away.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/stories-setup.webp" alt="Choosing the kinds of stories"><br>What you like</td>
<td width="50%" valign="top"><img src="docs/images/story.webp" alt="A chapter to read"><br>A chapter</td>
</tr>
</table>

A few questions follow. They never change your reviews. Old stories stay on your shelf, each with its cover and its kind, and you can show one kind at a time.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/story-question.webp" alt="A question about the story"><br>A question</td>
<td width="50%" valign="top"><img src="docs/images/stories-shelf.webp" alt="The shelf of stories"><br>The shelf</td>
</tr>
</table>

### Streak, goals and badges

**The streak** needs only 5 reviews or 10 minutes a day. Every 7 days you earn a freeze, which covers a missed day by itself. If a streak does break, one bigger day within three days brings it back.

**The goals of the day** are chosen for you, or by you: minutes, new words, reviews, answers said aloud, conversations, episodes and more.

![Choosing your own daily goals](docs/images/choose-goals.webp)

**Fifty badges**, each with its own drawing, for days, hours, words, reviews, speaking and more. A new one fills the screen, with a sound you can turn off.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/badge-won.webp" alt="A new badge"><br>A new badge</td>
<td width="50%" valign="top"><img src="docs/images/badges.webp" alt="The badges"><br>All of them, and what is left for each</td>
</tr>
</table>

### Progress

Your hours and the date you will reach your goal at this pace, how many words stayed with you, your hardest words, and your hours by week.

![The Progress page](docs/images/progress.webp)

Your words by level, type and topic:

![Words by level, type and topic](docs/images/word-facts.webp)

### Languages

Learn more than one. Each language has its own words, level, goal and hours; the streak and the badges are shared. Deleting one saves a copy first, and can be undone.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/language-menu.webp" alt="The language menu"><br>Switch from the top of any page</td>
<td width="50%" valign="top"><img src="docs/images/new-language.webp" alt="Adding a language"><br>Add another</td>
</tr>
</table>

**The language can explain itself.** Choose English explained in English, and meanings, situations, hints and corrections come in simple English, a level easier than yours. Your own language stays one click away.

![A review explained in English](docs/images/own-review-hints.webp)

### Settings and AI

Use one AI for everything or a different one for each job: writing cards, checking answers, choosing photos. It works with Anthropic, OpenAI, Gemini, xAI and OpenRouter keys, or with Claude Code, Codex, Grok Build and Antigravity on your computer. Each one says whether it is free, part of a subscription or paid by use.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/settings.webp" alt="Settings: languages, AI and keys"><br>An AI for each job</td>
<td width="50%" valign="top"><img src="docs/images/settings-data.webp" alt="Settings: voice, sounds, appearance and data"><br>Voice, sounds, appearance and a copy of your data</td>
</tr>
</table>

**AI usage** shows how many tokens were used, on which days and for what.

![Tokens by day, by job and by model](docs/images/usage.webp)

### Back up and restore

Everything you do in KiboWeb is on your computer only, so save a copy now and then.

![Your data in Settings: Save a copy and Bring back a copy](docs/images/backup-save.webp)

**Save a copy.** Open Settings, go to **Your data** and press **Save a copy**. Your browser downloads one file, such as `kiboweb-2026-12-27.zip`. Keep it somewhere else: a USB stick, another computer or your cloud drive.

| In the copy | Not in it |
| --- | --- |
| Words, photos and reviews, in every language you learn | API keys |
| Hours, streak, goals and badges | Sign-ins of programs such as Claude Code |
| Structures, stories, talks and settings | Sound files of the Studio. Its songs and lyrics are there, and ask for the file again |

The file is not encrypted, so anyone who has it can read what you wrote.

**Bring back a copy.**

1. In the same place, press **Bring back a copy** and choose the `.zip` file. There is no need to unpack it.
2. Press **Replace**. The copy takes the place of everything that is there now; the two are not merged. Keys saved on this computer stay.
3. Press **Open KiboWeb**.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/backup-replace.webp" alt="KiboWeb asks before it replaces everything with the copy"><br>It asks first</td>
<td width="50%" valign="top"><img src="docs/images/backup-done.webp" alt="The copy is back, and what was there before is kept"><br>What was there before is kept</td>
</tr>
</table>

**Move to another computer.** [Install KiboWeb](#run-it) there and go through the setup, where you connect your AI again. You can skip the photos key and the first words, because the copy brings your words. Then bring back the copy as above. That computer needs the same version of KiboWeb or a newer one.

**Changed your mind?** What was there before a copy came back is in the `data` folder, as a file such as `before-2026-12-27-10-51-16.db`. Make a copy of that file, name it `kiboweb.db`, zip it, and bring that zip back the same way.

### Dark mode and phones

Light, dark, or the same as your system.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/dark-today.webp" alt="Today in dark mode"><br>Today</td>
<td width="50%" valign="top"><img src="docs/images/dark-review-fix.webp" alt="A review in dark mode"><br>Review</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/images/dark-words-grid.webp" alt="My words in dark mode"><br>My words</td>
<td width="50%" valign="top"><img src="docs/images/dark-word-page.webp" alt="A word in dark mode"><br>A word</td>
</tr>
</table>

Every page fits a narrow screen too. KiboWeb answers only to the computer it runs on, so opening it from a phone is not part of it.

<table>
<tr>
<td width="25%" valign="top"><img src="docs/images/phone-today.webp" alt="Today on a narrow screen"><br>Today</td>
<td width="25%" valign="top"><img src="docs/images/phone-review-hints.webp" alt="A review on a narrow screen"><br>Review</td>
<td width="25%" valign="top"><img src="docs/images/phone-words-grid.webp" alt="My words on a narrow screen"><br>My words</td>
<td width="25%" valign="top"><img src="docs/images/phone-badge-won.webp" alt="A new badge on a narrow screen"><br>A badge</td>
</tr>
</table>

## Run it

Needs Node.js 22.13 or newer, and one AI. The first run asks which one to use:

- **An API key** from Gemini, Anthropic, OpenAI, xAI or OpenRouter. Choose this one if you are not sure. You don't need a paid plan: a Gemini key is free with a Google account, and the setup shows the steps. On the free plan Google may use what is sent, such as your sentences, to improve its products.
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

Words, photos, settings and any keys saved in Settings are in `data/`. Never publish that folder. To keep your data safe or move it to another computer, see [Back up and restore](#back-up-and-restore).

On Windows you can also open KiboWeb as a program. Run `desktop/app/KiboWeb.exe` once and it adds KiboWeb to the Start menu. It starts the server without a terminal, shows KiboWeb in a window of its own (it needs Chrome or Edge), and stops the server when you close that window. After the code changes, the next opening builds it first. The window has its own browser profile, so allow the microphone once there. After a change in `desktop/src`, build it with `dotnet build desktop/src/KiboWeb.csproj -c Release -o desktop/app`.

It also starts the note by the clock, `desktop/app/KiboWebNote.exe`, which stays there after KiboWeb is closed and opens with Windows. Right-click its icon to turn that off or to close it. It leaves each word as a text file in `data/notes`. After a change in `desktop/note`, build it with `dotnet build desktop/note/KiboWebNote.csproj -c Release -o desktop/app`.

On Windows there is also an optional desktop widget, `widget/app/KiboWeb.exe`. After a change in `widget/src`, build it with `dotnet build widget/src/KiboWeb.csproj -c Release -o widget/app`.

### On a server, for several people

KiboWeb can also run on a server, where each person signs in and has their own words, progress and AI key. Nobody can make an account from the site: you make them in the terminal.

<p align="center"><img src="docs/images/sign-in.webp" width="560" alt="The sign-in page, with a name and a password"></p>

1. Put `KIBOWEB_ADDRESS=https://kiboweb.example.com` in `.env`, with your own address. From then on every page asks for an account, and only that address is answered. It has to be https; the microphone needs that too.
2. `npm ci && npm run build && npm start`. It still listens on `127.0.0.1:4600`, so put a web server with https in front of it that passes the `Host` header on. With [Caddy](https://caddyserver.com) that is `reverse_proxy 127.0.0.1:4600` under your address.
3. Make the accounts. The password is shown once, and can be changed in Settings:

```sh
npm run accounts                    # who has an account
npm run accounts add <name>
npm run accounts password <name>    # a new one, when it was forgotten
npm run accounts block <name>       # no more signing in; the words stay
npm run accounts unblock <name>
```

Each account's data is in its own folder in `data/accounts/`. To move your words from your computer, use **Save a copy** there and **Bring back a copy** in your account. On a server only AI services with a key work: the programs and AI keys of the server itself are never used for an account.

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
| `lib/talks.ts`, `lib/talk-store.ts`, `lib/core/talk*.ts`, `lib/core/manners.ts`, `lib/core/grade.ts`, `lib/core/spoken.ts`, `lib/core/report.ts` | Speaking and writing: scenes, how each person talks, the partner's lines, feedback, the score, tidying what the microphone wrote, the ideal conversation, the report, and the mistakes to say right |
| `lib/studio.ts`, `lib/song-store.ts`, `lib/core/songs.ts` | The Studio: songs, their files and lyrics |
| `lib/core/voice.ts`, `lib/client/voice.worker.ts` | Takes the music out of a song, in the browser |
| `lib/structures.ts`, `lib/structure-store.ts` | Finds structures in a text and explains them in the background; where they are kept |
| `app/(main)/`, `app/review`, `app/practice`, `app/welcome` | The pages. They read the store directly |
| `components/ui/` | shadcn components, wearing the design's CSS |
| `components/` | What the pages show, one folder per area |
| `app/styles/` | The design's own CSS, one file per area. Colours and sizes are in `tokens.css` |
| `lib/client/` | Browser only: requests, keyboard, voice, study clock |
| `app/widget`, `components/widget`, `lib/widget.ts`, `widget/` | The widget on the desktop: its page, what it shows, and the Windows program around it |
| `desktop/` | The Windows program that opens KiboWeb from the Start menu and stops it on closing, and the note by the clock |
| `app/api/` | The routes the pages call |
| `lib/app.ts` | Puts it all together, once for each learner |
| `lib/accounts.ts`, `lib/session.ts`, `lib/hosted.ts`, `bin/accounts.ts` | Accounts and signing in, only on a server |
| `lib/upload.ts`, `lib/public-fetch.ts` | Routes that take large files, and fetching an address someone gave: both with care for a server |
| `proxy.ts` | Refuses requests from other websites, and on a server from people who aren't signed in |

```sh
npm test
npm run typecheck
npm run build && npm start
```

## Services it uses

No lesson, transcript, photo or key is in this repository. The app fetches what you ask for, to your computer, when you ask for it. Some of the places it asks are not published services, so they can change or refuse at any time:

- **YouTube captions and lists** come from the addresses YouTube's own apps use, not from its official API. When they refuse, paste the transcript instead.
- **Show videos** are public clips and episodes from the official YouTube channels of Friends, Adventure Time, Peppa Pig and Bluey. KiboWeb embeds YouTube's player and does not download or keep the video files. The videos belong to their makers. KiboWeb is not connected to any of them.
- **BBC 6 Minute English and TED-Ed** texts belong to the BBC and TED. TED's [terms](https://ted.com/about/our-organization/our-policies-terms/ted-com-terms-of-use) limit automated collection and use with AI, and allow personal and educational use under CC BY-NC-ND. Do not republish what the library fetches. KiboWeb is not connected to either.
- **Podcasts** are read from the public feeds their makers publish for podcast players, and played from there. The texts are the transcripts they put beside them. The pictures are the shows' own covers, and the thumbnails of the same episodes on their YouTube channels. All of it belongs to them: [Listening Time](https://podcasts.apple.com/us/podcast/id1556878879) (Conner Pe), [Slow German](https://slowgerman.com) (Annik Rubens), [Immer wieder Deutsch](https://immerwiederdeutsch.com), [Deutsch sprechen und verstehen](https://richtig-deutsch-sprechen.de/), [Escargot](https://escargot-frenchpodcast.buzzsprout.com), [Español Intermedio and Avanzado](https://www.spanishlanguagecoach.com/), [Podcast Italiano](https://www.podcastitaliano.com/podcast/principiante), [Italiano ON-Air](https://podcast.scuolaleonardo.com) (Scuola Leonardo da Vinci), [Fluent Fiction - Turkish](https://www.fluentfiction.com) (Verbari LLC) and [News in Simple Turkish](https://podcasts.apple.com/us/podcast/id1555317767) (Turkish Learners Network). It is for your own study: do not republish it. If you like a show, support it. KiboWeb is not connected to any of them.
- **Songs** are files you bring yourself; KiboWeb doesn't download any. Lyrics are looked up at [LRCLIB](https://lrclib.net), a free community service, by the song's name and artist. They belong to their writers: use them for your own study and do not republish them.
- **Covers of songs** are looked up at [MusicBrainz](https://musicbrainz.org) by name and artist, and fetched from the [Cover Art Archive](https://coverartarchive.org). They belong to their owners and stay on your computer.
- **The tool that takes the music out** is [Demucs](https://github.com/facebookresearch/demucs) (htdemucs). Its trained weights are not in this repository: your copy of KiboWeb downloads them from the npm package [demucs](https://www.npmjs.com/package/demucs) when you first ask for it. They are for personal and research use only.
- **AI programs on your own plan.** Anthropic [asks developers](https://code.claude.com/docs/en/legal-and-compliance) to use API keys, and does not let an app route requests through a plan on behalf of its users; it does let you sign in to the unmodified Claude Code yourself. Whether a tool like this one fits is not something Anthropic has confirmed to us, and we have not confirmed it with OpenAI, xAI or Google either. An API key avoids the question.
- **Free models of OpenRouter** may be run by services that keep what they get, so KiboWeb allows that for them only. For its paid models it asks for services that do not.
- **Photos** come from Pixabay, Pexels, Wikimedia Commons and Openverse, each with its own license.

## Security

It listens on `127.0.0.1` only and refuses requests from other websites. On your own computer it has no sign-in, so never put it on a public address without `KIBOWEB_ADDRESS` ([On a server](#on-a-server-for-several-people)). Passwords are kept as scrypt hashes, and ten wrong ones in a row make an account wait 15 minutes. Keys saved in Settings are kept as they are in `data/`: whoever runs the server can read them, and everything else there.

## License

[AGPL-3.0](LICENSE), copyright (C) 2026 AhmedMahmoud929. You may use, change and share it; if you share a changed version or run one as a service for others, share its source too. The parts made by others, and the KiboWeb name and logo, are in [THIRD_PARTY.md](THIRD_PARTY.md).
