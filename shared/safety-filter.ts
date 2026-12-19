import type { WordEntry, WordLanguage, WordSeverity } from './chat-types.ts';

export interface WordList {
  severe: string[];
  mild: string[];
  updatedAt: number;
}

// Default word list covering English, Banglish, and Bangla script.
export const DEFAULT_WORD_LIST: WordList = {
  severe: [
    // English severe profanity, sexual solicitation, and threats
    'motherfucker',
    'fuck you',
    'fucking',
    'fuck',
    'blowjob',
    'handjob',
    'porn',
    'nudes',
    'nude pic',
    'dickpic',
    'dick pic',
    'send nudes',
    'sext',
    'horny',
    'rape',
    'rapist',
    'cunt',
    'whore',
    'slut',
    'bitch',
    'nigger',
    'faggot',
    'child porn',
    'pedophile',
    // Banglish severe / explicit
    'madarchod',
    'magir pola',
    'khankir pola',
    'khanki',
    'banchod',
    'behenchod',
    'choda',
    'chudbo',
    'chud',
    'bara',
    'bhoda',
    'voda',
    'dhon',
    'nunu',
    'haramzada',
    'haramjada',
    'kuttar baccha',
    'beshya',
    'besha',
    'noti',
    'randi',
    'chagolchod',
    'nude dao',
    'pic dao nude',
    // Bangla script severe / explicit
    'মাদারচোদ',
    'খানকির পোলা',
    'খানকি',
    'মাগির পোলা',
    'মাগি',
    'বানচোদ',
    'চোদা',
    'চুদি',
    'চুদবো',
    'ভুদা',
    'ভোদা',
    'হারামজাদা',
    'কুত্তার বাচ্চা',
    'বেশ্যা',
    'ধর্ষণ',
    'পর্ন',
    'ন্যুড',
  ],
  mild: [
    // English mild profanity / insults / spammy phrasing
    'shit',
    'bullshit',
    'asshole',
    'bastard',
    'idiot',
    'moron',
    'stupid',
    'shut up',
    'loser',
    'dumbass',
    'jackass',
    'scammer',
    'free money',
    'earn money fast',
    'crypto signal',
    // Banglish mild
    'shala',
    'sala',
    'bal',
    'baal',
    'gadha',
    'bokachoda',
    'chagol',
    'bolod',
    'pagol',
    'bewakuf',
    'harami',
    'fokinni',
    'kamla',
    // Bangla mild
    'শালা',
    'বাল',
    'গাধা',
    'ছাগল',
    'বলদ',
    'হারামি',
    'ফকিন্নি',
    'বেয়াদব',
    'বেয়াদব',
  ],
  updatedAt: 0,
};

const BANGLISH_HINTS = new Set([
  'madarchod', 'magir pola', 'khankir pola', 'khanki', 'banchod', 'behenchod',
  'choda', 'chudbo', 'chud', 'bara', 'bhoda', 'voda', 'dhon', 'nunu',
  'haramzada', 'haramjada', 'kuttar baccha', 'beshya', 'besha', 'noti',
  'randi', 'chagolchod', 'nude dao', 'pic dao nude',
  'shala', 'sala', 'bal', 'baal', 'gadha', 'bokachoda', 'chagol', 'bolod',
  'pagol', 'bewakuf', 'harami', 'fokinni', 'kamla',
]);

export function inferWordLanguage(word: string): WordLanguage {
  if (/[\u0980-\u09FF]/.test(word)) {
    return 'bn';
  }
  if (BANGLISH_HINTS.has(word.trim().toLowerCase())) {
    return 'banglish';
  }
  return 'en';
}

export function buildDefaultWordEntries(): WordEntry[] {
  const now = Date.now();
  const make = (words: readonly string[], severity: WordSeverity): WordEntry[] =>
    words.map((word, index) => ({
      id: `def_${severity}_${index + 1}`,
      word,
      language: inferWordLanguage(word),
      severity,
      updatedAt: now,
    }));
  return [...make(DEFAULT_WORD_LIST.severe, 'block'), ...make(DEFAULT_WORD_LIST.mild, 'mild')];
}

const ZERO_WIDTH_RE = /[\u200B-\u200D\u202A-\u202E\u2066-\u2069\uFEFF\u00AD]/g;
const BANGLA_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

function stripZeroWidth(text: string): string {
  return text.normalize('NFC').replace(ZERO_WIDTH_RE, '');
}

function toAsciiDigits(text: string): string {
  return text.replace(/[০-৯]/g, (ch) => BANGLA_DIGITS[ch] ?? ch);
}

function collapseRuns(text: string, maxRun = 1): string {
  let out = '';
  let prev = '';
  let count = 0;
  for (const ch of text) {
    if (ch === prev) {
      count += 1;
      if (count <= maxRun) {
        out += ch;
      }
    } else {
      prev = ch;
      count = 1;
      out += ch;
    }
  }
  return out;
}

function normalizeLatin(text: string): string {
  const lowered = stripZeroWidth(text).toLowerCase();
  let mapped = '';
  for (const ch of lowered) {
    mapped += LEET_MAP[ch] ?? ch;
  }
  return mapped.replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function normalizeBangla(text: string): string {
  return stripZeroWidth(text).toLowerCase().replace(/\s+/g, ' ').trim();
}

function hasBanglaScript(text: string): boolean {
  return /[\u0980-\u09FF]/.test(text);
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchesWordList(text: string, words: readonly string[]): string | null {
  if (!text || words.length === 0) {
    return null;
  }
  const cleanBangla = normalizeBangla(text);
  const compactBangla = cleanBangla.replace(/[\s.\-_*·্]+/g, '');
  const cleanLatin = normalizeLatin(text);
  const collapsedLatin = collapseRuns(cleanLatin, 1);
  // Collapse sequences of single spaced letters (e.g. "f u c k" or "f.u.c.k" -> "fuck").
  const despacedLatin = cleanLatin.replace(/\b([a-z])(?:\s+(?=[a-z]\b))+/g, '$1');

  for (const rawWord of words) {
    const word = rawWord.trim();
    if (!word) {
      continue;
    }
    if (hasBanglaScript(word)) {
      const target = normalizeBangla(word);
      const compactTarget = target.replace(/[\s.\-_*·্]+/g, '');
      if (target && (cleanBangla.includes(target) || (compactTarget.length >= 3 && compactBangla.includes(compactTarget)))) {
        return word;
      }
      continue;
    }

    const normWord = normalizeLatin(word);
    if (!normWord) {
      continue;
    }
    const boundaryRe = new RegExp(`(?:^|\\s)${escapeRegExp(normWord)}(?:$|\\s)`);
    if (boundaryRe.test(cleanLatin) || boundaryRe.test(despacedLatin)) {
      return word;
    }
    if (normWord.length >= 4) {
      const collapsedWord = collapseRuns(normWord, 1);
      if (collapsedWord.length >= 3) {
        const collapsedRe = new RegExp(`(?:^|\\s)${escapeRegExp(collapsedWord)}(?:$|\\s)`);
        if (collapsedRe.test(collapsedLatin)) {
          return word;
        }
      }
    }
  }
  return null;
}

// Masking patterns (all linear-time, bounded quantifiers, no nested repetition).
const EMAIL_RE = /[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,120}\.[A-Za-z]{1,24}/g;
const OBFUSCATED_EMAIL_RE =
  /\b[A-Za-z0-9._%+-]{1,40}\s*(?:\[at\]|\(at\)|\bat\b)\s*[A-Za-z0-9-]{1,40}\s*(?:\[dot\]|\(dot\)|\bdot\b|\.)\s*[A-Za-z]{2,12}\b/gi;
const URL_PROTO_RE = /\b(?:https?:\/\/|www\.)[^\s<>()[\]{}]{1,300}/gi;
const KNOWN_DOMAIN_RE =
  /\b(?:[A-Za-z0-9-]{1,40}\.){1,4}(?:com\.bd|com|net|org|io|co|bd|me|ly|gg|tv|xyz|info|app|dev|link|site|online|shop|store|club|fun|vip|top|tk|ml|ga|cf|in|uk|us|ca|au|de|fr|jp|sg|to|cc|be)(?:\/[^\s<>()[\]{}]{0,200})?\b/gi;
const SOCIAL_HANDLE_RE = /(^|[\s(,;:])@[A-Za-z0-9_][A-Za-z0-9_.]{1,29}\b/g;
const SOCIAL_PREFIX_RE =
  /\b(ig|insta|instagram|snap|snapchat|tg|telegram|fb|facebook|whatsapp|wa|imo|viber|discord|tiktok|twitter|x|skype|linkedin)\s*(?:id|handle|username|user)?(?:\s*[:=]\s*|\s+-\s+|\s+is\s+)([A-Za-z0-9_.+-](?:\s?[A-Za-z0-9_.+-]){1,39})\b/gi;
const BD_PHONE_RE =
  /(?:\+?88[\s.-]{0,2})?0\s?1\s?[3-9](?:[\s.-]{0,2}\d){8}\b/g;
const BANGLA_PHONE_RE =
  /(?:\+?৮৮[\s.-]{0,2})?০\s?১\s?[৩-৯](?:[\s.-]{0,2}[০-৯]){8}/g;
const INTL_PHONE_RE =
  /(?:^|[\s(,;:])(?:\+\d{1,3}[\s.-]{0,2})?(?:\(?\d{1,4}\)?[\s.-]{0,2}){2,11}\d{1,5}(?=$|[\s).,;!?])/g;

export interface MaskResult {
  text: string;
  masked: boolean;
}

export function maskContactInfo(raw: string): MaskResult {
  let text = stripZeroWidth(raw);
  const original = text;

  text = text.replace(EMAIL_RE, '***');
  text = text.replace(OBFUSCATED_EMAIL_RE, '***');
  text = text.replace(URL_PROTO_RE, '***');
  text = text.replace(KNOWN_DOMAIN_RE, (match) => {
    const dotIdx = match.indexOf('.');
    if (dotIdx <= 0) {
      return match;
    }
    const hostPart = match.slice(0, dotIdx);
    // Allow 1-letter shortener domains like t.me/user or x.com/user while keeping stray "a.in".
    if (hostPart.length < 2 && !match.includes('/') && !match.toLowerCase().startsWith('t.me') && !match.toLowerCase().startsWith('x.com')) {
      return match;
    }
    return '***';
  });
  text = text.replace(SOCIAL_HANDLE_RE, '$1***');
  text = text.replace(SOCIAL_PREFIX_RE, '$1: ***');
  text = text.replace(BD_PHONE_RE, '***');
  text = text.replace(BANGLA_PHONE_RE, '***');
  text = text.replace(INTL_PHONE_RE, (match) => {
    const digits = toAsciiDigits(match).replace(/\D/g, '');
    // Preserve short numbers (ages, years, emergency 999); mask 9–15 digit phone-like numbers.
    if (digits.length < 9 || digits.length > 15) {
      return match;
    }
    const leadMatch = /^[\s(,;:]/.exec(match);
    const lead = leadMatch ? leadMatch[0] : '';
    return `${lead}***`;
  });

  return { text, masked: text !== original };
}

// Underage self-identification signals (English, Banglish, Bangla).
// Excludes past-tense references ("when i was 15") and third-person mentions where practical.
const UNDERAGE_EXCLUSION_RE =
  /\b(?:when i was|back when|used to be|my (?:brother|sister|son|daughter|kid|cousin|nephew|niece|cat|dog)|years ago|at age)\b/i;

const UNDERAGE_ENGLISH_RE =
  /\b(?:i\s*am|i'm|im|my\s+age\s+(?:is|[:\-])|age\s*(?:is|[:\-])|age|turned|turning)\s+(1[0-7]|[6-9])(?!\s*(?:%|mins?\b|minutes?\b|secs?\b|seconds?\b|hrs?\b|hours?\b|days?\b|weeks?\b|months?\b|km\b|cm\b|ft\b|kg\b|lbs?\b|am\b|pm\b|ta\b|tay\b|tar\b|taka\b|tk\b|dollars?\b|usd\b|bdt\b|percent\b|th\b|st\b|nd\b|rd\b|m(?=\s|$)))(?:\s*(?:years?|yrs?|yo|y\/o))?\b/i;
const UNDERAGE_YO_RE =
  /\b(?:i\s*am|i'm|im)\s+(?:a\s+)?(1[0-7]|[6-9])\s*(?:years?\s*old|yrs?\s*old|yo|y\/o)\b/i;
const UNDERAGE_SCHOOL_RE =
  /\b(?:i\s*am|i'm|im)\s+(?:in\s+)?(?:class\s*(?:[5-9]|10)|grade\s*(?:[5-9]|10|11)|(?:6th|7th|8th|9th|10th)\s+grade|middle\s+school|a\s+minor|under\s*18|underage)\b/i;
const UNDERAGE_BANGLISH_RE =
  /\b(?:amar\s+boyosh|amar\s+boyos|amr\s+boyosh|amr\s+boyos|ami)\s*(?:ekhon\s+)?(1[0-7]|[6-9])(?!\s*(?:%|mins?\b|minutes?\b|secs?\b|seconds?\b|hrs?\b|hours?\b|days?\b|weeks?\b|months?\b|km\b|cm\b|ft\b|kg\b|am\b|pm\b|ta\b|tay\b|tar\b|taka\b|tk\b|bdt\b|th\b|st\b|nd\b|rd\b))(?:\s*(?:bochor|bosor|years?|yrs?))?\b/i;
const UNDERAGE_BANGLISH_CLASS_RE =
  /\b(?:ami|amr|amar)\s+(?:class|klas)\s*(?:[5-9]|10|five|six|seven|eight|nine|ten)\s*(?:e\s+pori|te\s+pori)?\b/i;
const UNDERAGE_BANGLA_RE =
  /(?:আমার\s+ব(?:য়|য়|য)স|আমি)\s*(?:এখন\s+)?(?:1[0-7]|[6-9]|১[০-৭]|[৬-৯])(?!\s*(?:%|মিনিট|সেকেন্ড|ঘণ্টা|ঘন্টা|দিন|সপ্তাহ|মাস|টাকা|টা|টায়|টায়|বার|জন|km|min))(?:\s*(?:বছর|বৎসর))?/;
const UNDERAGE_BANGLA_CLASS_RE =
  /(?:আমি|আমার)\s*(?:ক্লাস|শ্রেণি|শ্রেণী)\s*(?:[৫-৯]|১০|[5-9]|10)\s*(?:এ|তে)?\s*প(?:ড়|ড়|র)ি/;

export function detectUnderage(raw: string): boolean {
  const clean = stripZeroWidth(raw);
  if (UNDERAGE_EXCLUSION_RE.test(clean)) {
    return false;
  }
  const ascii = toAsciiDigits(clean);
  return (
    UNDERAGE_ENGLISH_RE.test(ascii) ||
    UNDERAGE_YO_RE.test(ascii) ||
    UNDERAGE_SCHOOL_RE.test(ascii) ||
    UNDERAGE_BANGLISH_RE.test(ascii) ||
    UNDERAGE_BANGLISH_CLASS_RE.test(ascii) ||
    UNDERAGE_BANGLA_RE.test(clean) ||
    UNDERAGE_BANGLA_CLASS_RE.test(clean)
  );
}

// Self-harm / suicide signals (English, Banglish, Bangla) with narrow wording to avoid jokes like "dying of laughter".
const SELF_HARM_PATTERNS: readonly RegExp[] = [
  /\b(?:kill|end|hurt|harm|cut|hang)\s+myself\b/i,
  /\b(?:want|wanna|going|gonna|plan(?:ning)?|thinking\s+(?:of|about)|wish)\s+to\s+(?:die|kill\s+myself|end\s+my\s+life|end\s+it\s+all)\b/i,
  /\b(?:end\s+my\s+life|take\s+my\s+(?:own\s+)?life|don'?t\s+want\s+to\s+live|dont\s+want\s+to\s+live|no\s+reason\s+to\s+live|better\s+off\s+dead)\b/i,
  /\b(?:commit\s+suicide|suicidal|suicide)\b/i,
  /\b(?:self[\s-]?harm|cutting\s+myself|slit\s+my\s+wrists?|overdose\s+on)\b/i,
  // Banglish
  /\b(?:ami\s+)?(?:morte\s+chai|morbo\s+ami|nijeke\s+shesh|nijeke\s+sesh|nijeke\s+mere|bachte\s+chai\s+na|bachtey\s+chai\s+na|ar\s+bachte\s+chai\s+na|atmahatya|attohotta|attohotya|atmahotta)\b/i,
  // Bangla script
  /(?:আত্মহত্যা|মরতে\s+চাই|মরে\s+যেতে\s+চাই|নিজেকে\s+শেষ|নিজেকে\s+মেরে|আর\s+বাঁচতে\s+চাই\s+না|বাঁচতে\s+চাই\s+না|নিজের\s+ক্ষতি)/,
];

export function detectSelfHarm(raw: string): boolean {
  const clean = stripZeroWidth(raw);
  return SELF_HARM_PATTERNS.some((re) => re.test(clean));
}

export function normalizeForSpamKey(raw: string): string {
  return stripZeroWidth(raw).toLowerCase().replace(/\s+/g, ' ').trim();
}
