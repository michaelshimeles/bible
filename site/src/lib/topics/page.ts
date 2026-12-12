/**
 * How a topic's page sets out its verses: by testament, in the Bible's order, with verses that
 * follow one another in a chapter shown together as one passage (Romans 8:38–39). The summary
 * under the page's heading is made from the list alone: how many verses, from how many books and
 * which testament, and the translations they're printed in. The same list, verse by verse, is the
 * page's ItemList for search engines.
 */
import { SITE_URL } from '#lib/config.js';

export interface Placed {
	/** The core's Book.index, 0 to 65. */
	book: number;
	/** From 1. */
	chapter: number;
	/** From 1. */
	verse: number;
}

/** Verses in the Bible's order: by book, then chapter, then verse. */
export const bibleOrder = <T extends Placed>(verses: T[]) =>
	[...verses].sort((a, b) => a.book - b.book || a.chapter - b.chapter || a.verse - b.verse);

/** The verses in the Bible's order, cut into runs that follow one another within a chapter. */
export function passages<T extends Placed>(verses: T[]): T[][] {
	const out: T[][] = [];
	for (const v of bibleOrder(verses)) {
		const run = out.at(-1);
		const last = run?.at(-1);
		if (run && last && last.book === v.book && last.chapter === v.chapter && last.verse + 1 === v.verse) run.push(v);
		else out.push([v]);
	}
	return out;
}

/** A passage's reference from its first verse's: "Romans 8:38" and 39 give "Romans 8:38–39". */
export const passageRef = (first: { ref: string; verse: number }, last: { verse: number }) =>
	last.verse === first.verse ? first.ref : `${first.ref}–${last.verse}`;

/**
 * The page's verses as a schema.org ItemList for its JSON-LD, the WebPage's main entity: each
 * verse's reference and the address of its own page, which the page links, in the page's order.
 */
export function verseList(path: string, name: string, verses: { ref: string; href: string }[]) {
	return {
		'@type': 'ItemList',
		'@id': `${SITE_URL}${path}#verses`,
		name,
		numberOfItems: verses.length,
		itemListElement: verses.map((v, i) => ({
			'@type': 'ListItem',
			position: i + 1,
			name: v.ref,
			url: `${SITE_URL}${v.href}`
		}))
	};
}

/** "a", "a and b", "a, b and c". */
export const listed = (items: string[]) =>
	items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The page's opening sentences, facts about the list and nothing else:
 * "27 verses from 17 books of the Bible: 11 from the Old Testament and 16 from the New Testament.
 * Psalms has the most, with 4. Each is printed in the King James Version (KJV) and the Berean
 * Standard Bible (BSB), with a link to its chapter."
 */
export function summary(
	verses: { book: number; bookName: string; newTestament: boolean }[],
	translations: { name: string; abbrev: string }[]
): string {
	const perBook = new Map<number, { name: string; n: number }>();
	for (const v of verses) {
		const b = perBook.get(v.book) ?? { name: v.bookName, n: 0 };
		b.n++;
		perBook.set(v.book, b);
	}
	const books = [...perBook.entries()].sort(([a], [b]) => a - b).map(([, b]) => b);
	const nt = verses.filter((v) => v.newTestament).length;
	const ot = verses.length - nt;
	const from = books.length === 1 ? books[0].name : `${count(books.length, 'book')} of the Bible`;
	const split =
		nt === 0
			? 'all from the Old Testament'
			: ot === 0
				? 'all from the New Testament'
				: `${ot} from the Old Testament and ${nt} from the New Testament`;
	const out = [`${count(verses.length, 'verse')} from ${from}${books.length === 1 ? '' : `: ${split}`}.`];
	const most = Math.max(0, ...books.map((b) => b.n));
	const top = books.filter((b) => b.n === most);
	if (books.length > 1 && most > 1) {
		const names = listed(top.map((b) => b.name));
		out.push(top.length === 1 ? `${names} has the most, with ${most}.` : `${names} have the most, with ${most} each.`);
	}
	const names = listed(translations.map((t) => `the ${t.name} (${t.abbrev})`));
	out.push(`${verses.length === 1 ? 'It is' : 'Each is'} printed in ${names}, with a link to its chapter.`);
	return out.join(' ');
}
