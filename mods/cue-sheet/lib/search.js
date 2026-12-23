// Search: which prompts a typed query keeps. Pure: no Herdr imports, so
// `node --test` can load this file.
//
// A prompt matches when its text holds every word of the query. Upper and
// lower case are the same, and so are letters with and without an accent.

/** Text as the search compares it: lower case, without accents. */
// Only the accents of Latin letters are dropped. In other scripts such a
// mark can make another letter.
const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * The words of a query, as the search compares them.
 *
 * @param {string} query
 * @returns {string[]} empty for a query with nothing in it
 */
export function words(query) {
  return fold(query).split(/\s+/).filter(Boolean);
}

/**
 * Whether a text holds every word of the query, in any order. A query with
 * nothing in it matches every text.
 *
 * @param {string} text
 * @param {string} query
 */
export function matches(text, query) {
  const hay = fold(text);
  return words(query).every((word) => hay.includes(word));
}

/**
 * The sections of the list with only the prompts that match. Returns the
 * same sections for a query with nothing in it.
 *
 * @template {{ text: string }} P
 * @param {{ pinned: P[], queue: P[], done: P[] }} sections
 * @param {string} query
 * @returns {{ pinned: P[], queue: P[], done: P[] }}
 */
export function filterSections(sections, query) {
  const wanted = words(query);
  if (wanted.length === 0) return sections;
  const keep = (prompts) =>
    prompts.filter((prompt) => {
      const hay = fold(prompt.text);
      return wanted.every((word) => hay.includes(word));
    });
  return { pinned: keep(sections.pinned), queue: keep(sections.queue), done: keep(sections.done) };
}

const isAccent = (code) => code >= 0x0300 && code <= 0x036f;

/**
 * Where the words of a query are in a text, to mark them on screen. The
 * text is compared one character at a time, the way `matches` compares
 * it, so each place found maps back to the text as written.
 *
 * @param {string} text
 * @param {string} query
 * @returns {{ start: number, end: number }[]} places in `text`, as for
 *   `slice`, in order and without overlap. Empty for a query with nothing in it.
 */
export function matchRanges(text, query) {
  const wanted = words(query);
  if (wanted.length === 0) return [];
  // The folded text, and for each of its characters the place in `text`
  // it came from.
  let folded = "";
  const starts = [];
  const ends = [];
  for (let i = 0; i < text.length;) {
    const char = String.fromCodePoint(text.codePointAt(i));
    const next = i + char.length;
    const plain = fold(char);
    for (let k = 0; k < plain.length; k++) {
      starts.push(i);
      ends.push(next);
    }
    folded += plain;
    i = next;
  }
  const found = [];
  for (const word of wanted) {
    for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) {
      let end = ends[at + word.length - 1];
      // An accent written as its own character stays with its letter.
      while (end < text.length && isAccent(text.charCodeAt(end))) end += 1;
      found.push({ start: starts[at], end });
    }
  }
  found.sort((a, b) => a.start - b.start || a.end - b.end);
  const ranges = [];
  for (const range of found) {
    const last = ranges[ranges.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else ranges.push({ ...range });
  }
  return ranges;
}

/** A word longer than this is cut into pieces, so that a long address can wrap. */
const PIECE = 24;

/**
 * A text with its marked places, cut the way the pane draws it: lines,
 * each a row of words that wrap, each word a run of marked and plain
 * pieces. The spaces after a word stay with it, as spaces that do not
 * collapse, so the rows wrap where plain text would.
 *
 * @param {string} text
 * @param {{ start: number, end: number }[]} ranges from matchRanges
 * @returns {{ text: string, mark: boolean }[][][]} lines of words of pieces
 */
export function markedLines(text, ranges) {
  const lines = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const tokens = [];
    // A word with the spaces after it, or the spaces a line starts with.
    for (const match of line.matchAll(/\S+\s*|\s+/g)) {
      const word = match[0].replace(/\s+$/, "");
      const spaces = "\u00a0".repeat(match[0].length - word.length);
      const from = offset + match.index;
      if (word === "") tokens.push(piecesOf(spaces, from, ranges, spaces.length));
      for (let at = 0; at < word.length; at += PIECE) {
        const part = word.slice(at, at + PIECE);
        const last = at + PIECE >= word.length;
        tokens.push(piecesOf(last ? part + spaces : part, from + at, ranges, part.length));
      }
    }
    lines.push(tokens);
    offset += line.length + 1;
  }
  return lines;
}

// One word as pieces: `shown` is what is drawn, and its first `length`
// characters are the ones of the text from `from` on. The spaces after
// them are never marked.
function piecesOf(shown, from, ranges, length) {
  const pieces = [];
  let at = 0;
  for (const range of ranges) {
    const start = Math.max(range.start - from, at);
    const end = Math.min(range.end - from, length);
    if (end <= start) continue;
    if (start > at) pieces.push({ text: shown.slice(at, start), mark: false });
    pieces.push({ text: shown.slice(start, end), mark: true });
    at = end;
  }
  if (at < shown.length) pieces.push({ text: shown.slice(at), mark: false });
  return pieces;
}
