/**
 * Reviewed high-confidence terms for the local MVP filter.
 * Keep this list in source control; it is intentionally not editable through the Admin UI.
 */
export const moderationHoldTerms = [
  "bitch",
  "fuck",
  "shit",
  "asshole",
  "bastard",
  "merde",
  "connard",
  "connasse",
  "pute",
  "salope",
] as const;

const leetReplacements = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
} as const satisfies Record<string, string>;

export function normalizeModerationText(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{Mark}/gu, "")
    .toLowerCase()
    .replace(/[013457@$]/g, (character) => {
      if (character in leetReplacements) {
        // SAFETY: The in operator check guarantees character is a key of leetReplacements.
        return leetReplacements[character as keyof typeof leetReplacements];
      }
      return character;
    });
}

/**
 * Match complete words, while allowing punctuation between letters for common
 * obfuscation. This avoids substring matches such as "shitake" or "class".
 */
function isAsciiLetter(character: string | undefined) {
  return character !== undefined && character >= "a" && character <= "z";
}

function containsWholeTerm(text: string, term: string) {
  for (let start = 0; start < text.length; start += 1) {
    if (!isAsciiLetter(text[start]) || isAsciiLetter(text[start - 1])) continue;

    let cursor = start;
    let termIndex = 0;
    while (termIndex < term.length) {
      while (cursor < text.length && !isAsciiLetter(text[cursor])) cursor += 1;
      if (text[cursor] !== term[termIndex]) break;
      cursor += 1;
      termIndex += 1;
    }

    if (termIndex !== term.length) continue;
    if (cursor === text.length || !isAsciiLetter(text[cursor])) return true;
  }
  return false;
}

export function shouldHoldContent(value: string) {
  const normalized = normalizeModerationText(value);
  return moderationHoldTerms.some((term) => containsWholeTerm(normalized, term));
}
