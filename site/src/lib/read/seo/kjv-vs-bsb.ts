/**
 * /compare/kjv-vs-bsb: the King James Version and the Berean Standard Bible side by side. A short
 * answer, a table, ten verses in both, questions and answers, and the sources. Each fact comes
 * from the core (crates/core/src/bundled.rs), LICENSES/README.md and LICENSES/bibles.md, or from a
 * page in SOURCES, which the answer that uses it links: the BSB's terms and FAQ on its own sites,
 * and Bridwell Library's page on the KJV's first edition. Nothing about which translation is
 * better, and no claim about how either was translated that no source makes. The verses are the
 * core's text, and both translations are in the public domain (LICENSES/README.md).
 *
 * Only the page's server load imports this, so no page's scripts carry its words.
 */
import { NAME, REPO_URL, SITE_NAME } from '#lib/config.js';
import { translationPath } from '../books';
import type { Core, VerseRef } from '../core';
import { COMPARISONS } from './comparisons';
import { BRAND, clip, type PageMeta, runsText } from './meta';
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

/** What the page's facts rest on, beyond the core's own metadata. */
export const SOURCES = {
	licences: {
		name: 'LICENSES/README.md',
		href: `${REPO_URL}/blob/main/LICENSES/README.md`,
		about: "where each built-in translation's text comes from, and why it may be shared"
	},
	bibles: {
		name: 'LICENSES/bibles.md',
		href: `${REPO_URL}/blob/main/LICENSES/bibles.md`,
		about: "eBible.org's copyright statements for the KJV and the BSB, word for word"
	},
	terms: {
		name: 'Berean Bible: Terms and Conditions',
		href: 'https://berean.bible/terms.htm',
		about: "the BSB's dedication to the public domain on April 30, 2023"
	},
	faq: {
		name: 'Berean Bibles: FAQs',
		href: 'https://bereanbibles.com/about-berean-study-bible/faqs/',
		about: 'where the Berean Bible sits between word-for-word and thought-for-thought translations'
	},
	bridwell: {
		name: 'Bridwell Library: First Edition of the King James Bible',
		href: 'https://bridwell.omeka.net/exhibits/show/prothrobible/english/kjv',
		about: 'the first edition, printed in London by Robert Barker in 1611'
	}
} satisfies Record<string, { name: string; href: string; about: string }>;

/** Each translation's source on eBible.org, as LICENSES/README.md names it. */
export const EBIBLE_IDS: Record<string, string> = { kjv: 'eng-kjv2006', bsb: 'engbsb' };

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

const PAGE = COMPARISONS.find((p) => p.pair.join() === 'kjv,bsb')!;

/** The page's data: its <head>, the answer at the top, the table, the verses, the questions and the sources. */
export async function kjvVsBsb(c: Core) {
	const [kjv, bsb] = await Promise.all(PAGE.pair.map((id) => c.load(id)));
	const pair = [kjv, bsb];
	const languages = new Intl.DisplayNames(['en'], { type: 'language' });

	// A verse each translation numbers as its own, neither missing nor joined to the next.
	const verses = VERSES.flatMap((ref) => {
		const texts = pair.map((t) => ({ t, v: c.verse(t.id, ref) }));
		if (!texts.every(({ v }) => v && v.number === ref.verse && v.numberEnd === ref.verse && runsText(v.runs))) return [];
		const index = c.books[ref.book].firstChapter + ref.chapter - 1;
		const label = `${c.chapterLabel(kjv.id, index)}:${ref.verse}`;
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

	const table = {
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

	const answer = [
		`The ${kjv.name} (${kjv.abbrev}) is an English translation first published in 1611, and the text here is its ${kjv.year} standardized text, whose dialect eBible.org lists as archaic British.`,
		`The ${bsb.name} (${bsb.abbrev}) is a modern English translation, in the public domain since April 30, 2023.`,
		`Both are free to read here, and the ${verses.length} verses below set them side by side.`
	].join(' ');

	const versePages = pair.every((t) => hasVersePages(c.bundled, t.id));
	const faq: { question: string; answer: Rich }[] = [
		{
			question: `Is the ${bsb.abbrev} public domain?`,
			answer: [
				`Yes. BSB Publishing and the Berean Bible Translation Committee dedicated the ${bsb.name} to the public domain on April 30, 2023. `,
				{ text: 'Its terms', href: SOURCES.terms.href },
				' say: "The Berean Bible and Majority Bible texts are officially dedicated to the public domain as of April 30, 2023. All uses are freely permitted."'
			]
		},
		{
			question: `Is the ${kjv.abbrev} public domain?`,
			answer: [
				"Outside the United Kingdom, yes. In the UK it is under the Crown's letters patent, so printing it or importing printed copies needs permission. Cambridge University Press, Oxford University Press and Collins hold the right to print it there. ",
				{ text: "eBible.org's copyright statement", href: SOURCES.bibles.href },
				' says the royal decree "has no effect outside of the UK, where this work is firmly in the Public Domain."'
			]
		},
		{
			question: `When was the ${kjv.abbrev} first published?`,
			answer: [
				'In 1611. Robert Barker printed the first edition in London that year, according to ',
				{ text: 'Bridwell Library', href: SOURCES.bridwell.href },
				`. The ${kjv.abbrev} on ${SITE_NAME} is the ${kjv.year} standardized text, from eBible.org.`
			]
		},
		{
			question: `Is the ${bsb.abbrev} a word-for-word translation?`,
			answer: [
				{ text: 'The Berean Bible FAQ', href: SOURCES.faq.href },
				` says: "The Berean Bible lies somewhere near the middle of the range from 'Word for Word' (Literal) Translations to 'Thought for Thought' (Dynamic) Translations. The literal and interlinear tiers are strict word-for-word translations."`
			]
		},
		{
			question: `Can I read the ${kjv.abbrev} and the ${bsb.abbrev} on ${SITE_NAME}?`,
			answer: [
				'Yes, free and with no account. Read ',
				{ text: `the ${kjv.name}`, href: translationPath(kjv.id) },
				' and ',
				{ text: `the ${bsb.name}`, href: translationPath(bsb.id) },
				versePages ? ' chapter by chapter, and open any verse on a page of its own. ' : ' chapter by chapter. ',
				'Both are built into ',
				{ text: `${NAME} for Mac`, href: '/download' },
				' too, where they work offline.'
			]
		}
	];

	const title = `${kjv.abbrev} vs ${bsb.abbrev}: Side-by-Side Bible Comparison${BRAND}`;
	const description = clip(
		`The ${kjv.name} and the ${bsb.name} compared: ${verses.length} verses side by side, each one's edition and licence, and whether both are public domain.`,
		155
	);
	const meta: PageMeta = {
		title,
		description,
		path: PAGE.path,
		crumbs: [
			{ name: 'Home', path: '/' },
			{ name: `${kjv.abbrev} vs ${bsb.abbrev}`, path: PAGE.path }
		],
		faq: faq.map((f) => ({ question: f.question, answer: plainText(f.answer) }))
	};

	return {
		meta,
		heading: `${kjv.abbrev} vs ${bsb.abbrev}`,
		subheading: `${kjv.name} and ${bsb.name}, side by side`,
		answer,
		table,
		verses,
		faq,
		sources: Object.values(SOURCES),
		notice: pair.map((t) => t.copyright)
	};
}
