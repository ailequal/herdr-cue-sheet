// The short form of a long prompt, as the list shows it when the prompt is
// not selected. Pure: no Herdr imports, so `node --test` can load this file.

/** A prompt longer than this shows its start only, until it is selected. */
export const PREVIEW_LINES = 6;
export const PREVIEW_CHARS = 400;

/**
 * The start of `text`: at most `lines` lines and `chars` characters, with
 * "…" when something was cut.
 *
 * @param {string} text
 * @returns {{ text: string, clipped: boolean }}
 */
export function preview(text, lines = PREVIEW_LINES, chars = PREVIEW_CHARS) {
  let short = text.split("\n").slice(0, lines).join("\n");
  if (short.length > chars) {
    // Not between the two halves of one character, such as an emoji.
    const code = short.charCodeAt(chars - 1);
    short = short.slice(0, code >= 0xd800 && code <= 0xdbff ? chars - 1 : chars);
  }
  if (short.length === text.length) return { text, clipped: false };
  return { text: `${short.replace(/\s+$/, "")}…`, clipped: true };
}
