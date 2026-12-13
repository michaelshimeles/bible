/**
 * What the pages that set two translations side by side (comparisons.ts) have in common: answers
 * with links in them, the verses both translations number alike, the table of what the core and
 * LICENSES/README.md say of each, and the questions every such page answers the same way. Each
 * page's own module (kjv-vs-bsb.ts, asv-vs-kjv.ts, kjv-vs-web.ts) adds its answer, its other
 * questions and its sources.
 *
 * Only those pages' server loads import this, so no page's scripts carry its words.
 */
import { NAME, SITE_NAME } from '#lib/config.js';
import { translationPath } from '../books';
import type { Core, TranslationInfo, VerseRef } from '../core';
import { runsText } from './meta';
import { hasVersePages, verseHref } from './pages';

/** A link in a sentence. */
export interface Linked {
	text: string;
	href: string;
}

/** Words, some of them links: an answer that links its source or one of the site's pages. */
export type Rich = (string | Linked)[];

/** The words alone, as the FAQPage in the JSON-LD gives an answer. */
export const plainText = (words: Rich) => words.map((w) => (typeof w === 'string' ? w : w.text)).join('');

/** Each translation's source on eBible.org, as LICENSES/README.md names it. */
export const EBIBLE_IDS: Record<string, string> = { kjv: 'eng-kjv2006', bsb: 'engbsb', asv: 'eng-asv', web: 'engwebp' };

/** The verses set side by side, in the Bible's order: the book from 0, the chapter and verse from 1. */
export const VERSES: VerseRef[] = [
	{ book: 0, chapter: 1, verse: 1 }, // Genesis 1:1
	{ book: 18, chapter: 23, verse: 1 }, // Psalm 23:1
	{ book: 19, chapter: 3, verse: 5 }, // Proverbs 3:5
	{ book: 22, chapter: 40, verse: 31 }, // Isaiah 40:31
	{ book: 23, chapter: 29, verse: 11 }, // Jeremiah 29:11
	{ book: 39, chapter: 6, verse: 33 }, // Matthew 6:33
	{ book: 42, chapter: 3, verse: 16 }, // John 3:16
	{ book: 44, chapter: 8, verse: 28 }, // Romans 8:28
	{ book: 49, chapter: 4, verse: 13 }, // Philippians 4:13
	{ book: 54, chapter: 3, verse: 16 } // 2 Timothy 3:16
];

/**
 * The verses in both translations, each linked to its verse page. Only a verse each translation
 * numbers as its own, neither missing nor joined to the next. The first translation names the
 * chapter.
 */
export function sideBySide(c: Core, pair: TranslationInfo[], refs: VerseRef[] = VERSES) {
	return refs.flatMap((ref) => {
		const texts = pair.map((t) => ({ t, v: c.verse(t.id, ref) }));
		if (!texts.every(({ v }) => v && v.number === ref.verse && v.numberEnd === ref.verse && runsText(v.runs))) return [];
		const index = c.books[ref.book].firstChapter + ref.chapter - 1;
		const label = `${c.chapterLabel(pair[0].id, index)}:${ref.verse}`;
		return [
			{
				label,
				texts: texts.map(({ t, v }) => ({
					id: t.id,
					abbrev: t.abbrev,
					label: `${label} in the ${t.abbrev}`,
					href: verseHref(c.books, t.id, index, ref.verse),
					runs: v!.runs
				}))
			}
		];
	});
}

/** The table: what the core's metadata and LICENSES/README.md say of each translation. */
export function glance(pair: TranslationInfo[]) {
	const languages = new Intl.DisplayNames(['en'], { type: 'language' });
	return {
		columns: pair.map((t) => ({ abbrev: t.abbrev, href: translationPath(t.id) })),
		rows: [
			{ label: 'Full name', cells: pair.map((t) => t.name) },
			{ label: 'Abbreviation', cells: pair.map((t) => t.abbrev) },
			{ label: 'Language', cells: pair.map((t) => languages.of(t.language) ?? t.language) },
			{ label: 'Edition', cells: pair.map((t) => (t.year ? String(t.year) : '')) },
			{ label: 'Licence', cells: pair.map((t) => t.license) },
			{ label: 'Words of Christ in red', cells: pair.map((t) => (t.redLetters ? 'Yes' : 'No')) },
			{ label: 'Text on this site', cells: pair.map((t) => `eBible.org, ${EBIBLE_IDS[t.id]}`) }
		]
	};
}

/** "Is the KJV public domain?", answered from eBible.org's statement in LICENSES/bibles.md (at `bibles`). */
export const kjvPublicDomain = (kjv: TranslationInfo, bibles: string) => ({
	question: `Is the ${kjv.abbrev} public domain?`,
	answer: [
		"Outside the United Kingdom, yes. In the UK it is under the Crown's letters patent, so printing it or importing printed copies needs permission. Cambridge University Press, Oxford University Press and Collins hold the right to print it there. ",
		{ text: "eBible.org's copyright statement", href: bibles },
		' says the royal decree "has no effect outside of the UK, where this work is firmly in the Public Domain."'
	] as Rich
});

/** "Can I read both on Simply My Bible?": where, and the verse pages if both have them. */
export function readBoth(c: Core, [a, b]: TranslationInfo[]) {
	const versePages = [a, b].every((t) => hasVersePages(c.bundled, t.id));
	return {
		question: `Can I read the ${a.abbrev} and the ${b.abbrev} on ${SITE_NAME}?`,
		answer: [
			'Yes, free and with no account. Read ',
			{ text: `the ${a.name}`, href: translationPath(a.id) },
			' and ',
			{ text: `the ${b.name}`, href: translationPath(b.id) },
			versePages ? ' chapter by chapter, and open any verse on a page of its own. ' : ' chapter by chapter. ',
			'Both are built into ',
			{ text: `${NAME} for Mac`, href: '/download' },
			' too, where they work offline.'
		] as Rich
	};
}
