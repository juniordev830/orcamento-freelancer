/** Detect incomplete Unicode without rejecting valid surrogate pairs (e.g. emoji). */
export function hasIncompleteUnicode(value: string): boolean {
  return /[\uD800-\uDFFF]/u.test(value);
}

/**
 * Prevent terminal controls, explicit bidi manipulation and hidden line breaks.
 * Notes allow CR/LF/tab because their Markdown representation flattens them.
 * Ordinary RTL text and emoji joiners remain valid.
 */
export function hasUnsafeControls(value: string, multiline = false): boolean {
  const text = multiline ? value.replace(/[\r\n\t]/g, '') : value;
  return /[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(text);
}
