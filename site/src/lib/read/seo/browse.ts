/**
 * Links into the reader's pages from the homepage, /read and /about: each built-in translation's
 * page, a dozen books' pages and the topics, and from /read the page that compares translations.
 * They're plain data, so a page without the core, like the homepage, can draw them, and plain
 * links, so search engines find them in the server's HTML.
 */
import { TOPICS_PATH } from '#lib/topics/index.js';
import { BOOKS, bookFromSlug, bookPath, translationPath } from '../books';

export interface Link {
	href: string;
	name: string;
}

/**
 * The core's bundled translations with its names, in its order. browse.test.ts checks they match.
 */
export const TRANSLATIONS = [
	{ id: 'kjv', abbrev: 'KJV', name: 'King James Version' },
	{ id: 'web', abbrev: 'WEB', name: 'World English Bible' },
	{ id: 'bsb', abbrev: 'BSB', name: 'Berean Standard Bible' },
	{ id: 'asv', abbrev: 'ASV', name: 'American Standard Version' },
	{ id: 'ylt', abbrev: 'YLT', name: "Young's Literal Translation" },
	{ id: 'dby', abbrev: 'DBY', name: 'Darby Translation' },
	{ id: 'wbs', abbrev: 'WBS', name: 'Webster Bible' },
	{ id: 'rv1909', abbrev: 'RV1909', name: 'Reina-Valera 1909' },
	{ id: 'bes', abbrev: 'BES', name: 'La Biblia en Español Sencillo' }
] as const;

export const translationLinks: Link[] = TRANSLATIONS.map((t) => ({ href: translationPath(t.id), name: t.name }));

/**
 * The translation the book links open in. It's the reader's default, and its pages had most of the
 * reader's Google Search impressions in the same weeks as below.
 */
export const BOOKS_IN = TRANSLATIONS[0];

/**
 * The twelve books whose reader pages Google Search showed most from 4 November to 1 December
 * 2026, counting the book's, its chapters' and its verses' pages in every translation. In the
 * Bible's order.
 */
const BOOK_SLUGS = [
	'genesis',
	'psalms',
	'proverbs',
	'isaiah',
	'matthew',
	'john',
	'romans',
	'ephesians',
	'philippians',
	'hebrews',
	'james',
	'1-john'
];

export const bookLinks: Link[] = BOOK_SLUGS.map((slug) => {
	const book = bookFromSlug(BOOKS, slug);
	if (!book) throw new Error(`No book ${slug}`);
	return { href: bookPath(BOOKS_IN.id, book), name: book.name };
});

export const topicsLink: Link = { href: TOPICS_PATH, name: 'Bible verses by topic' };

/**
 * /compare, which comparisons.ts names COMPARE_PATH (compare-hub.test.ts checks they match).
 * Importing it from there would put comparisons.ts in a chunk of its own, one more script to
 * preload on the homepage and every reader page.
 */
export const compareLink: Link = { href: '/compare', name: 'Compare Bible translations side by side' };
