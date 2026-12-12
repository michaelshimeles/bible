/**
 * Translations whose verses have pages of their own (/read/kjv/john/3/16). The others' verses are
 * linked in their chapter (#v16). DECISIONS.md (Web) has the numbers: all seven would make the
 * build about twice the size and three times as slow. It has a module of its own so that
 * topics/index.ts can read it without putting meta.ts in the homepage's scripts. meta.ts exports it
 * too.
 */
export const VERSE_PAGES = ['kjv', 'bsb', 'web'];
