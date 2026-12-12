/**
 * Topic pages (/topics/<slug>, "27 Bible Verses About Anxiety"): Marketing's copy and verse lists
 * in topics.json, which build.mjs makes from topics.src.mjs and validate.mjs checks (README.md).
 * The file holds references only; the route takes each verse's KJV and BSB text from the core when
 * it prerenders the page. /topics lists them, the topics sitemap names them, a verse's own page
 * links to the topics that list it, and a chapter's or a book's page in the KJV, the BSB or the WEB
 * to the topics that list any of its verses.
 */
import type { Core, VerseRef } from '#lib/read/core.js';
import { VERSE_PAGES } from '#lib/read/seo/verse-pages.js';
import { listed } from './page';

export interface TopicVerse {
	/** "John 3:16", "Psalm 23:4". */
	ref: string;
	/** The core's book name, "Psalms", "Song of Solomon". */
	book: string;
	/** The core's Book.index, 0 to 65. */
	book_index: number;
	/** bookSlug(book), "song-of-solomon". */
	book_slug: string;
	/** From 1. */
	chapter: number;
	/** From 1. */
	verse: number;
}

export interface Topic {
	/** The address, /topics/<slug>: lower case, digits and hyphens. */
	slug: string;
	/** "Anxiety", "God's Love", "the Holy Spirit": the words after "Bible Verses About". */
	topic: string;
	/** The page's whole title, ending in " | " and SITE_NAME. */
	title: string;
	/** The search result's description, at most 155 characters. */
	description: string;
	/** A paragraph of plain text under the heading. */
	intro: string;
	/** Other topics' slugs. */
	related: string[];
	/** In Marketing's order. The page sets them out by testament in the Bible's order (page.ts). */
	verses: TopicVerse[];
}

/** A topic that lists verses of a chapter, and which of them. */
export interface ChapterTopic {
	topic: Topic;
	/** The chapter's verses it lists, in order. */
	verses: number[];
}

/** A topic that lists verses of a book, and how many. */
export interface BookTopic {
	topic: Topic;
	verses: number;
}

/** A chapter or book page's link to a topic's page: "Prayer", /topics/prayer and "verses 1–3". */
export interface TopicLink {
	name: string;
	href: string;
	/** Which of the chapter's verses the topic lists (verseNumbers), or how many of the book's. */
	verses: string;
}

/** The translations a topic page prints each verse in (its title says "KJV & BSB"). */
export const TOPIC_TRANSLATIONS = ['kjv', 'bsb'];

/**
 * The translations whose chapter and book pages link to the topics. These are the two the topic
 * pages print and any other translation in VERSE_PAGES, since its verse pages link to their topics
 * already. That adds the WEB.
 */
export const TOPIC_LINK_TRANSLATIONS = [...new Set([...TOPIC_TRANSLATIONS, ...VERSE_PAGES])];

export const TOPICS_PATH = '/topics';
export const topicPath = (slug: string) => `${TOPICS_PATH}/${slug}`;

/** The topic as a link's or a list's words: "The Holy Spirit". */
export const topicName = (t: Topic) => t.topic[0].toUpperCase() + t.topic.slice(1);

const key = (v: VerseRef) => `${v.book}:${v.chapter}:${v.verse}`;
const chapterKey = (book: number, chapter: number) => `${book}:${chapter}`;

interface Indexes {
	list: Topic[];
	byVerse: Map<string, Topic[]>;
	byChapter: Map<string, ChapterTopic[]>;
	byBook: Map<number, BookTopic[]>;
}

let read: Promise<Indexes> | undefined;

/**
 * topics.json, on the server only. The pages that use it have no client-side code, and keeping the
 * file out of the client's scripts keeps it out of what the reader's service worker caches.
 */
function data() {
	read ??= (async (): Promise<Indexes> => {
		const byVerse = new Map<string, Topic[]>();
		const byChapter = new Map<string, ChapterTopic[]>();
		const byBook = new Map<number, BookTopic[]>();
		if (!import.meta.env.SSR) return { list: [], byVerse, byChapter, byBook };
		const list: Topic[] = (await import('./topics.json')).default;
		for (const t of list) {
			for (const v of t.verses) {
				const k = key({ book: v.book_index, chapter: v.chapter, verse: v.verse });
				byVerse.set(k, [...(byVerse.get(k) ?? []), t]);
				const c = chapterKey(v.book_index, v.chapter);
				const here = byChapter.get(c) ?? [];
				const entry = here.find((e) => e.topic === t);
				if (entry) entry.verses.push(v.verse);
				else here.push({ topic: t, verses: [v.verse] });
				byChapter.set(c, here);
			}
		}
		// Each topic's verses in order, and the topics in the order of their first verse. The sort is
		// stable, so two that start at the same verse keep topics.json's order.
		for (const here of byChapter.values()) {
			for (const e of here) e.verses.sort((a, b) => a - b);
			here.sort((a, b) => a.verses[0] - b.verses[0]);
		}
		// A book's topics, most verses first, then in the order of their first verse there: its
		// chapters' lists, in the book's order, then a stable sort by count.
		const chapters = [...byChapter.keys()].map((k) => k.split(':').map(Number));
		for (const [book, chapter] of chapters.sort((a, b) => a[0] - b[0] || a[1] - b[1])) {
			const inBook = byBook.get(book) ?? [];
			for (const e of byChapter.get(chapterKey(book, chapter))!) {
				const entry = inBook.find((b) => b.topic === e.topic);
				if (entry) entry.verses += e.verses.length;
				else inBook.push({ topic: e.topic, verses: e.verses.length });
			}
			byBook.set(book, inBook);
		}
		for (const inBook of byBook.values()) inBook.sort((a, b) => b.verses - a.verses);
		return { list, byVerse, byChapter, byBook };
	})();
	return read;
}

/** Every topic, in topics.json's order. */
export const topics = async () => (await data()).list;

/** The topics that list a verse, in topics.json's order. */
export const topicsWith = async (v: VerseRef) => (await data()).byVerse.get(key(v)) ?? [];

/**
 * Whether a translation numbers a chapter's verses as the KJV does, which is how topics.json numbers
 * them. It may leave verses out, as the BSB and the WEB leave out Luke 17:36, but it may not join two
 * or number one the KJV doesn't have. The WEB ends Romans 14 with 24–26, the KJV's Romans 16:25–27,
 * and by the numbers alone that can't be told from a chapter whose verses moved. `index` counts
 * chapters from 0, as the core does.
 */
function numberedAsKjv(c: Pick<Core, 'verses'>, translation: string, index: number) {
	const kjv = new Set(c.verses('kjv', index).map((v) => v.number));
	const own = c.verses(translation, index);
	return own.length > 0 && own.every((v) => v.numberEnd <= v.number && kjv.has(v.number));
}

/**
 * The topics that list verses of a chapter (`chapter` from 1, as in a VerseRef), each with the
 * verses it lists there, in the order of its first one. Only in a translation whose pages link to
 * the topics, and only where it numbers the chapter's verses as the KJV does; none otherwise. The
 * core must have loaded the KJV and the translation.
 */
export async function topicsInChapter(
	c: Pick<Core, 'books' | 'verses'>,
	translation: string,
	book: number,
	chapter: number
): Promise<ChapterTopic[]> {
	if (!TOPIC_LINK_TRANSLATIONS.includes(translation)) return [];
	const here = (await data()).byChapter.get(chapterKey(book, chapter)) ?? [];
	return here.length && numberedAsKjv(c, translation, c.books[book].firstChapter + chapter - 1) ? here : [];
}

/**
 * The topics that list verses of a book (`book` from 0, as in a VerseRef), each with how many, most
 * first, then in the order of their first verse there. Only in a translation whose pages link to
 * the topics, and index.test.ts checks that each of those has every verse they list. None in
 * another. A book's page names no verse numbers, so a chapter numbered unlike the KJV's counts too.
 */
export const topicsInBook = async (translation: string, book: number): Promise<BookTopic[]> =>
	TOPIC_LINK_TRANSLATIONS.includes(translation) ? ((await data()).byBook.get(book) ?? []) : [];

/** How many of a book's verses a topic lists, in words: "1 verse", "12 verses". */
export const verseCount = (n: number) => `${n} ${n === 1 ? 'verse' : 'verses'}`;

/** A chapter's verses in words, a run of them as one: "verse 3", "verses 6–7", "verses 1, 4–6 and 9". */
export function verseNumbers(verses: number[]): string {
	const runs: number[][] = [];
	for (const v of verses) {
		const run = runs.at(-1);
		if (run && run.at(-1)! + 1 === v) run.push(v);
		else runs.push([v]);
	}
	const words = runs.map((r) => (r.length === 1 ? `${r[0]}` : `${r[0]}–${r.at(-1)}`));
	return `${verses.length === 1 ? 'verse' : 'verses'} ${listed(words)}`;
}
