// Lógica de texto pura: sin DOM ni estado, para poder probarla con Node.

const MAX_SENTENCE = 260; // Las frases muy largas hacen fallar a algunas voces.
const MIN_CUT = 80;
const CHARS_PER_SECOND = 14.5; // Ritmo medio de una voz a velocidad 1×.
const SPEAKABLE = /[\p{L}\p{N}]/u;

const COMMON_WORDS = {
  es: new Set('el la los las que de y en un una por con para se del es'.split(' ')),
  en: new Set('the of and to in is that for it with as was on are'.split(' ')),
};

/** Devuelve 'es' o 'en' según las palabras más comunes del principio del texto. */
export function detectLanguage(text) {
  const words = text.slice(0, 6000).toLowerCase().match(/\p{L}+/gu) || [];
  const count = (lang) => words.filter((word) => COMMON_WORDS[lang].has(word)).length;
  return count('en') > count('es') ? 'en' : 'es';
}

/** Corta una frase larga por una coma o un espacio. */
function splitLong(sentence) {
  const parts = [];
  let rest = sentence;
  while (rest.length > MAX_SENTENCE) {
    const limit = MAX_SENTENCE - 20;
    let cut = Math.max(rest.lastIndexOf(', ', limit), rest.lastIndexOf('; ', limit));
    if (cut < MIN_CUT) cut = rest.lastIndexOf(' ', limit);
    if (cut < 1) cut = limit;
    parts.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 1);
  }
  if (rest) parts.push(rest);
  return parts;
}

function splitSentences(paragraph, lang) {
  const segmenter = new Intl.Segmenter(lang, { granularity: 'sentence' });
  return [...segmenter.segment(paragraph)].flatMap(({ segment }) => splitLong(segment));
}

/**
 * Divide el texto en párrafos y frases.
 * Cada trozo es { text, start, index }: `start` es su posición en el texto
 * original e `index` su número de frase (null si no hay nada que leer, p. ej. "***").
 */
export function parseText(text, lang) {
  const paragraphs = [];
  const sentences = [];
  for (const match of text.matchAll(/[^\n]+/g)) {
    if (!match[0].trim()) continue;
    let start = match.index;
    const pieces = splitSentences(match[0], lang).map((pieceText) => {
      const piece = { text: pieceText, start, index: null };
      start += pieceText.length;
      if (SPEAKABLE.test(pieceText)) {
        piece.index = sentences.length;
        sentences.push(piece);
      }
      return piece;
    });
    paragraphs.push(pieces);
  }
  return { paragraphs, sentences };
}

/** Frase que contiene esa posición; vuelve al principio si ya se terminó. */
export function sentenceAt(sentences, position) {
  const index = sentences.findIndex((s) => s.start + s.text.length > position);
  return Math.max(0, index);
}

/** Texto de un archivo en UTF-8, en UTF-16 o con la codificación antigua de Windows. */
export function decodeText(buffer) {
  const [first, second] = new Uint8Array(buffer);
  if (first === 0xff && second === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (first === 0xfe && second === 0xff) return new TextDecoder('utf-16be').decode(buffer);

  const text = new TextDecoder().decode(buffer);
  const unreadable = text.match(/\ufffd/g)?.length ?? 0;
  const special = text.match(/[^\x00-\x7f]/g)?.length ?? 0;
  // Un UTF-8 con algún byte dañado conserva bien la mayoría de los acentos.
  const isUtf8 = unreadable === 0 || special - unreadable > unreadable;
  return isUtf8 ? text : new TextDecoder('windows-1252').decode(buffer);
}

/** Limpia los espacios y saltos de línea sobrantes de un archivo importado. */
export function normalizeText(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Título a partir de la primera línea con contenido. */
export function titleFrom(text) {
  const line = text.trim().split('\n')[0].trim();
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line || 'Sin título';
}

export function percentRead(position, length) {
  return length ? Math.min(100, Math.round((100 * position) / length)) : 0;
}

/** Caracteres que se leen en esos minutos. */
export const charactersIn = (minutes, rate) => minutes * 60 * CHARS_PER_SECOND * rate;

export function timeLeft(characters, rate) {
  const minutes = characters / (CHARS_PER_SECOND * rate) / 60;
  if (minutes < 1) return 'menos de 1 min';
  const total = Math.round(minutes);
  if (total < 60) return `~${total} min`;
  return `~${Math.floor(total / 60)} h ${total % 60} min`;
}

export function formatRate(rate) {
  return `${String(Number(rate.toFixed(2))).replace('.', ',')}×`;
}
