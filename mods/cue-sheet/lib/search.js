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
