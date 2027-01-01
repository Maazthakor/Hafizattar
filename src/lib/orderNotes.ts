// The owner's private note on an order (for example "call before dispatch"). Customers never see it. Pure, so the
// server and the tests use the same rules.

export const INTERNAL_NOTE_MAX_LENGTH = 1000;

/**
 * Cleans a note before it is saved: removes control characters (line breaks and tabs are kept), turns Windows
 * line breaks into plain ones, trims both ends, and caps the length in characters (an emoji counts as one).
 * Anything that is not text becomes an empty note.
 */
export function normalizeInternalNote(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const withoutControls = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  const trimmed = withoutControls.replace(/\r\n?/g, '\n').trim();
  return Array.from(trimmed).slice(0, INTERNAL_NOTE_MAX_LENGTH).join('');
}
