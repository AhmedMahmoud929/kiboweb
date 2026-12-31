// The languages KiboWeb teaches, and the ones it explains in. A new one needs an entry here, and one to learn also a picture for the setup: public/welcome/languages-<code>.webp.

export const LEARNING = ['en', 'de', 'fr', 'es', 'it', 'tr'] as const;
/** The language being learned. */
export type Learning = (typeof LEARNING)[number];
export const NATIVE = ['arz', 'ar', 'en', 'fr', 'de', 'es', 'it', 'tr'] as const;
/** The language of the meanings, situations and corrections. It can be the one being learned. */
export type Native = (typeof NATIVE)[number];
export interface Tongues { learning: Learning; native: Native }

export type Taught = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';
interface LearningInfo {
  name: string;
  own: string;
  /** A picture in public/flags: of the country whose accent the cards give. */
  flag: string;
  /** For the browser's voice and microphone. */
  speech: string;
  /** Whose pronunciation cards give. */
  accent: string;
  examples: string[];
  /** The same situation as in NATIVE_INFO, answered. */
  answer: string;
  /** What to do in a situation that doesn't say it. */
  say: string;
  voiceTest: string;
  /** What Kibo says when it is chosen in the setup. */
  hello: string;
  /** What someone at this level can read without help. */
  levels: Record<Taught, string>;
}

export const LEARNING_INFO: Record<Learning, LearningInfo> = {
  en: {
    name: 'English', own: 'English', flag: 'us', speech: 'en-US', accent: 'General American', examples: ['refund', 'run out of', 'reliable'],
    answer: 'We need to *postpone* the meeting to Monday.', say: 'What do you say?', voiceTest: 'This is how fast English is read to you.', hello: 'Good choice. Let’s talk!',
    levels: {
      A1: 'I live in a small flat with my brother.',
      A2: 'Last weekend we went to the beach, but it was too cold to swim.',
      B1: 'I was going to call you, but my phone died on the way home.',
      B2: 'If I had known the train would be late, I would have taken the bus.',
      C1: 'She brushed off the criticism, though it clearly got under her skin.',
    },
  },
  de: {
    name: 'German', own: 'Deutsch', flag: 'de', speech: 'de-DE', accent: 'Standard German', examples: ['Termin', 'aufgeben', 'zuverlässig'],
    answer: 'Wir müssen das Treffen auf Montag *verschieben*.', say: 'Was sagst du?', voiceTest: 'So schnell wird dir Deutsch vorgelesen.', hello: 'Sehr gut. Los geht’s!',
    levels: {
      A1: 'Ich wohne mit meinem Bruder in einer kleinen Wohnung.',
      A2: 'Letztes Wochenende waren wir am Strand, aber es war zu kalt zum Schwimmen.',
      B1: 'Ich wollte dich anrufen, aber unterwegs war mein Akku leer.',
      B2: 'Hätte ich gewusst, dass der Zug Verspätung hat, wäre ich mit dem Bus gefahren.',
      C1: 'Sie tat die Kritik mit einem Lächeln ab, obwohl sie ihr sichtlich naheging.',
    },
  },
  fr: {
    name: 'French', own: 'Français', flag: 'fr', speech: 'fr-FR', accent: 'Standard French', examples: ['rendez-vous', 'se rendre compte', 'fiable'],
    answer: 'Il faut *reporter* la réunion à lundi.', say: 'Qu’est-ce que tu dis ?', voiceTest: 'Voici à quelle vitesse le français t’est lu.', hello: 'Très bien. On y va !',
    levels: {
      A1: 'J’habite dans un petit appartement avec mon frère.',
      A2: 'Le week-end dernier, nous sommes allés à la plage, mais il faisait trop froid pour se baigner.',
      B1: 'J’allais t’appeler, mais mon téléphone s’est éteint sur le chemin du retour.',
      B2: 'Si j’avais su que le train aurait du retard, j’aurais pris le bus.',
      C1: 'Elle a balayé les critiques d’un revers de main, bien qu’elles l’aient visiblement touchée.',
    },
  },
  es: {
    name: 'Spanish', own: 'Español', flag: 'es', speech: 'es-ES', accent: 'Castilian Spanish', examples: ['cita', 'darse cuenta', 'fiable'],
    answer: 'Tenemos que *aplazar* la reunión al lunes.', say: '¿Qué dices?', voiceTest: 'Así de rápido se te lee en español.', hello: '¡Genial! ¡Vamos!',
    levels: {
      A1: 'Vivo en un piso pequeño con mi hermano.',
      A2: 'El fin de semana pasado fuimos a la playa, pero hacía demasiado frío para bañarse.',
      B1: 'Iba a llamarte, pero me quedé sin batería de camino a casa.',
      B2: 'Si hubiera sabido que el tren llegaría tarde, habría cogido el autobús.',
      C1: 'Restó importancia a las críticas, aunque era evidente que le habían calado hondo.',
    },
  },
  it: {
    name: 'Italian', own: 'Italiano', flag: 'it', speech: 'it-IT', accent: 'Standard Italian', examples: ['appuntamento', 'rendersi conto', 'affidabile'],
    answer: 'Dobbiamo *rimandare* la riunione a lunedì.', say: 'Che cosa dici?', voiceTest: 'Ecco a che velocità ti viene letto l’italiano.', hello: 'Perfetto. Andiamo!',
    levels: {
      A1: 'Abito in un piccolo appartamento con mio fratello.',
      A2: 'Lo scorso fine settimana siamo andati al mare, ma faceva troppo freddo per fare il bagno.',
      B1: 'Stavo per chiamarti, ma il telefono si è spento mentre tornavo a casa.',
      B2: 'Se avessi saputo che il treno era in ritardo, avrei preso l’autobus.',
      C1: 'Ha liquidato le critiche con un sorriso, benché l’avessero visibilmente ferita.',
    },
  },
  tr: {
    name: 'Turkish', own: 'Türkçe', flag: 'tr', speech: 'tr-TR', accent: 'Istanbul Turkish', examples: ['randevu', 'vazgeçmek', 'güvenilir'],
    answer: 'Toplantıyı pazartesiye *ertelememiz* gerekiyor.', say: 'Ne dersin?', voiceTest: 'Türkçe sana bu hızda okunuyor.', hello: 'Harika. Hadi başlayalım!',
    levels: {
      A1: 'Kardeşimle küçük bir evde oturuyorum.',
      A2: 'Geçen hafta sonu sahile gittik ama hava yüzmek için çok soğuktu.',
      B1: 'Seni arayacaktım ama eve dönerken telefonumun şarjı bitti.',
      B2: 'Trenin gecikeceğini bilseydim otobüse binerdim.',
      C1: 'Eleştirileri gülüp geçiştirdi, oysa içten içe kırıldığı her hâlinden belliydi.',
    },
  },
};

interface NativeInfo {
  name: string;
  own: string;
  flag: string;
  /** For the `lang` attribute. */
  tag: string;
  dir: 'rtl' | 'ltr';
  script: 'Arabic' | 'Latin';
  /** What Kibo says when it is chosen to explain, in the setup. */
  agreed: string;
  /** A situation as cards ask it. */
  situation: [string, string];
  /** The other kinds of question a card can ask. */
  tell: [string, string];
  write: [string, string];
  translate: [string, string];
}

export const NATIVE_INFO: Record<Native, NativeInfo> = {
  arz: { name: 'Egyptian Arabic', own: 'العربي المصري', flag: 'eg', tag: 'ar', dir: 'rtl', script: 'Arabic', agreed: 'تمام، هشرحلك بالمصري.', situation: ['الاجتماع بكرة، والعميل طلب يبقى يوم الاتنين.', 'قول لمديرك.'],
    tell: ['افتكر مرة النت وقّف شغلك.', 'احكي حصل إيه.'], write: ['بتكتب تقرير عن مشروع اتأخر.', 'اكتب السبب في جملة.'],
    translate: ['أجّلنا السفر عشان أخويا تعب.', 'ترجم الجملة.'] },
  ar: { name: 'Standard Arabic', own: 'العربية الفصحى', flag: 'ar', tag: 'ar', dir: 'rtl', script: 'Arabic', agreed: 'حسنًا، سأشرح لك بالفصحى.', situation: ['الاجتماع غدًا، والعميل يريده يوم الاثنين.', 'أخبر مديرك.'],
    tell: ['تذكّر يومًا انقطع فيه الإنترنت وأنت تعمل.', 'احكِ ما حدث.'], write: ['تكتب تقريرًا عن مشروع تأخر.', 'اكتب السبب في جملة.'],
    translate: ['أجّلنا السفر لأن أخي مرض.', 'ترجم الجملة.'] },
  en: { name: 'English', own: 'English', flag: 'us', tag: 'en', dir: 'ltr', script: 'Latin', agreed: 'Sure, I’ll explain in English.', situation: ['The meeting is tomorrow, but the client asked for Monday.', 'Tell your manager.'],
    tell: ['Think of a day when the internet stopped your work.', 'Tell what happened.'], write: ['You are writing a report about a project that is late.', 'Give the reason in one sentence.'],
    translate: ['We moved the trip because my brother got ill.', 'Translate the sentence.'] },
  fr: { name: 'French', own: 'Français', flag: 'fr', tag: 'fr', dir: 'ltr', script: 'Latin', agreed: 'D’accord, j’explique en français.', situation: ['La réunion est demain, mais le client la veut lundi.', 'Dis-le à ton responsable.'],
    tell: ['Pense à un jour où une panne d’internet a bloqué ton travail.', 'Raconte.'], write: ['Tu écris un rapport sur un projet en retard.', 'Donne la raison en une phrase.'],
    translate: ['On a repoussé le voyage parce que mon frère était malade.', 'Traduis la phrase.'] },
  de: { name: 'German', own: 'Deutsch', flag: 'de', tag: 'de', dir: 'ltr', script: 'Latin', agreed: 'Gut, ich erkläre auf Deutsch.', situation: ['Das Treffen ist morgen, aber der Kunde möchte es am Montag.', 'Sag es deinem Chef.'],
    tell: ['Denk an einen Tag, an dem das Internet bei der Arbeit ausfiel.', 'Erzähl, was passiert ist.'], write: ['Du schreibst einen Bericht über ein verspätetes Projekt.', 'Nenne den Grund in einem Satz.'],
    translate: ['Wir haben die Reise verschoben, weil mein Bruder krank war.', 'Übersetze den Satz.'] },
  es: { name: 'Spanish', own: 'Español', flag: 'es', tag: 'es', dir: 'ltr', script: 'Latin', agreed: 'Vale, te lo explico en español.', situation: ['La reunión es mañana, pero el cliente la quiere el lunes.', 'Díselo a tu jefe.'],
    tell: ['Piensa en un día en que internet te dejó sin trabajar.', 'Cuenta qué pasó.'], write: ['Escribes un informe sobre un proyecto que va con retraso.', 'Da la razón en una frase.'],
    translate: ['Aplazamos el viaje porque mi hermano se puso enfermo.', 'Traduce la frase.'] },
  it: { name: 'Italian', own: 'Italiano', flag: 'it', tag: 'it', dir: 'ltr', script: 'Latin', agreed: 'Va bene, ti spiego in italiano.', situation: ['La riunione è domani, ma il cliente la vuole lunedì.', 'Dillo al tuo capo.'],
    tell: ['Pensa a un giorno in cui internet ti ha bloccato il lavoro.', 'Racconta che cosa è successo.'], write: ['Scrivi una relazione su un progetto in ritardo.', 'Spiega il motivo in una frase.'],
    translate: ['Abbiamo rimandato il viaggio perché mio fratello stava male.', 'Traduci la frase.'] },
  tr: { name: 'Turkish', own: 'Türkçe', flag: 'tr', tag: 'tr', dir: 'ltr', script: 'Latin', agreed: 'Tamam, Türkçe açıklarım.', situation: ['Toplantı yarın ama müşteri pazartesi olmasını istiyor.', 'Bunu müdürüne söyle.'],
    tell: ['İnternet kesildiği için çalışamadığın bir günü düşün.', 'Ne olduğunu anlat.'], write: ['Geciken bir proje hakkında rapor yazıyorsun.', 'Nedenini bir cümleyle yaz.'],
    translate: ['Kardeşim hastalandığı için geziyi erteledik.', 'Cümleyi çevir.'] },
};

/** English explained in English: meanings are then simple words and not translations. */
export const explainsItself = ({ learning, native }: Tongues): boolean => native === learning;
/** The language that explains, for a sentence: "Egyptian Arabic", or "simple English" when it is the one being learned. */
export const explainedIn = (tongues: Tongues): string => `${explainsItself(tongues) ? 'simple ' : ''}${NATIVE_INFO[tongues.native].name}`;
/** A language of the learner's own beside the one being learned. */
export const anotherThan = (learning: Learning, wish: Native = 'arz'): Native => (wish === learning ? NATIVE.find((n) => n !== learning) ?? 'arz' : wish);

/** False when a meaning is plainly not in the language it should be explained in. */
export function isIn(native: Native, text: string): boolean {
  const arabic = /\p{Script=Arabic}/u.test(text);
  return NATIVE_INFO[native].script === 'Arabic' ? arabic : !arabic && /\p{Script=Latin}/u.test(text);
}

/** The language a text is really in. One written before the explaining language was changed stays as it was. */
export function tongueOf(text: string, { learning, native }: Tongues): Native {
  if (/\p{Script=Arabic}/u.test(text)) return NATIVE_INFO[native].script === 'Arabic' ? native : 'arz';
  return NATIVE_INFO[native].script === 'Arabic' && /\p{Script=Latin}/u.test(text) ? learning : native;
}
