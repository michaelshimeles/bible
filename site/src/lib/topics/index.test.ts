/**
 * The indexes behind a chapter page's and a book page's topic links: which topics list verses of a
 * chapter or a book, and which verses, from topics.json and the translations' own verse numbers.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { BOOKS } from '#lib/read/books.js';
import { core, type Core } from '#lib/read/core.js';
import { VERSE_PAGES } from '#lib/read/seo/meta.js';
import { TOPIC_LINK_TRANSLATIONS, TOPIC_TRANSLATIONS, topics, topicsInBook, topicsInChapter, verseNumbers } from './index';

let c: Core;

beforeAll(async () => {
	c = await core();
	await Promise.all(c.bundled.map((id) => c.load(id)));
}, 120_000);

/** "slug book:chapter:verse" for every verse a translation's chapter pages link a topic for. */
async function chapterLinks(translation: string) {
	const pairs: string[] = [];
	for (const book of BOOKS) {
		for (let chapter = 1; chapter <= book.chapters; chapter++) {
			for (const t of await topicsInChapter(c, translation, book.index, chapter)) {
				for (const verse of t.verses) pairs.push(`${t.topic.slug} ${book.index}:${chapter}:${verse}`);
			}
		}
	}
	return pairs;
}

describe('verseNumbers', () => {
	it('names one verse, a run and a list, a run as one', () => {
		expect(verseNumbers([3])).toBe('verse 3');
		expect(verseNumbers([6, 7])).toBe('verses 6–7');
		expect(verseNumbers([3, 11])).toBe('verses 3 and 11');
		expect(verseNumbers([7, 8, 19])).toBe('verses 7–8 and 19');
		expect(verseNumbers([1, 4, 5, 6, 9])).toBe('verses 1, 4–6 and 9');
	});
});

describe('TOPIC_LINK_TRANSLATIONS', () => {
	it('is the translations the topic pages print and the others with verse pages: the KJV, the BSB and the WEB', () => {
		expect(TOPIC_LINK_TRANSLATIONS).toEqual(['kjv', 'bsb', 'web']);
		for (const id of [...TOPIC_TRANSLATIONS, ...VERSE_PAGES]) expect(TOPIC_LINK_TRANSLATIONS).toContain(id);
	});

	it('has every verse every topic lists, under the same number, as one verse of its own', async () => {
		for (const id of TOPIC_LINK_TRANSLATIONS) {
			for (const t of await topics()) {
				for (const v of t.verses) {
					const verse = c.verse(id, { book: v.book_index, chapter: v.chapter, verse: v.verse });
					expect(verse?.number, `${id} ${v.ref}`).toBe(v.verse);
					expect(Math.max(verse!.number, verse!.numberEnd), `${id} ${v.ref}`).toBe(v.verse);
				}
			}
		}
	});
});

describe('topicsInChapter', () => {
	it("lists every topic's every verse once, under its own chapter, in the KJV and the BSB", async () => {
		const listed = (await topics()).flatMap((t) =>
			t.verses.map((v) => `${t.slug} ${v.book_index}:${v.chapter}:${v.verse}`)
		);
		expect((await chapterLinks('kjv')).sort()).toEqual([...listed].sort());
		expect((await chapterLinks('bsb')).sort()).toEqual([...listed].sort());
	});

	it('orders the topics by their first verse, then as topics.json does, and each one’s verses', async () => {
		const psalm119 = (await topicsInChapter(c, 'kjv', 18, 119)).map((t) => [t.topic.slug, t.verses]);
		expect(psalm119).toEqual([
			['temptation', [11]],
			['strength', [28]],
			['grief', [50]],
			['comfort', [50, 76]],
			['sleep', [148]],
			['peace', [165]]
		]);
		// Money lists Philippians 4:19 before 4:11 and 12.
		const money = (await topicsInChapter(c, 'kjv', 49, 4)).find((t) => t.topic.slug === 'money');
		expect(money?.verses).toEqual([11, 12, 19]);
	});

	it('gives the same topics in the KJV, the BSB and the WEB, and none in another', async () => {
		const slugs = async (id: string) => (await topicsInChapter(c, id, 18, 5)).map((t) => t.topic.slug);
		expect(await slugs('kjv')).toEqual(['prayer', 'protection', 'joy']);
		for (const id of ['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs', 'rv1909', 'bes', 'nlt']) {
			expect(await slugs(id), id).toEqual(TOPIC_LINK_TRANSLATIONS.includes(id) ? await slugs('kjv') : []);
		}
	});

	it('links every chapter in the WEB as in the KJV but Romans 14, which the WEB numbers its own way', async () => {
		const kjv = await chapterLinks('kjv');
		const web = await chapterLinks('web');
		// Romans 14:8 (Death) and 14:19 (Peace): the WEB ends the chapter with 14:24–26, the KJV's
		// Romans 16:25–27, so its numbers alone can't show its other verses kept theirs.
		expect(kjv.filter((p) => !web.includes(p))).toEqual(['death 44:14:8', 'peace 44:14:19']);
		expect(web.filter((p) => !kjv.includes(p))).toEqual([]);
		expect(await topicsInChapter(c, 'web', 44, 14)).toEqual([]);
		expect((await topicsInChapter(c, 'kjv', 44, 14)).map((t) => t.topic.slug)).toEqual(['death', 'peace']);
		// The WEB has no Luke 17:36, which leaves the other verses' numbers as they are.
		expect(c.verses('web', BOOKS[41].firstChapter + 16).map((v) => v.number)).not.toContain(36);
		expect((await topicsInChapter(c, 'web', 41, 17)).map((t) => [t.topic.slug, t.verses])).toEqual([
			['forgiveness', [3, 4]],
			['faith', [5, 6]]
		]);
	});

	it('counts 355 chapters with topics in the KJV and the BSB, 354 in the WEB', async () => {
		const chapters = async (id: string) => new Set((await chapterLinks(id)).map((p) => p.split(' ')[1].replace(/:\d+$/, ''))).size;
		expect(await chapters('kjv')).toBe(355);
		expect(await chapters('bsb')).toBe(355);
		expect(await chapters('web')).toBe(354);
	});

	it('gives none for a chapter no topic lists a verse of', async () => {
		expect(await topicsInChapter(c, 'kjv', 18, 117)).toEqual([]);
		expect(await topicsInChapter(c, 'web', 18, 117)).toEqual([]);
	});
});

describe('topicsInBook', () => {
	it('lists each topic with verses in the book once, with how many, most first', async () => {
		const john = (await topicsInBook('kjv', 42)).map((t) => [t.topic.slug, t.verses]);
		expect(john).toHaveLength(28);
		expect(john.slice(0, 6)).toEqual([
			['jesus', 10],
			['salvation', 6],
			// Four each, in the order of their first verse in John: 5:24, 11:25, 13:34 and 14:16.
			['death', 4],
			['grief', 4],
			['love', 4],
			['holy-spirit', 4]
		]);
		expect((await topicsInBook('kjv', 30)).map((t) => [t.topic.slug, t.verses])).toEqual([['pride', 1]]);
		expect(await topicsInBook('kjv', 31)).toEqual([]); // Jonah
	});

	it('matches topics.json book by book, in the KJV, the BSB and the WEB alike, and gives none in another', async () => {
		const all = await topics();
		let links = 0;
		let books = 0;
		for (const book of BOOKS) {
			const kjv = await topicsInBook('kjv', book.index);
			const expected = all
				.map((t) => ({ slug: t.slug, verses: t.verses.filter((v) => v.book_index === book.index).length }))
				.filter((t) => t.verses);
			expect(kjv.map((t) => ({ slug: t.topic.slug, verses: t.verses })).sort((a, b) => a.slug.localeCompare(b.slug)), book.name).toEqual(
				expected.sort((a, b) => a.slug.localeCompare(b.slug))
			);
			for (let i = 1; i < kjv.length; i++) expect(kjv[i - 1].verses, book.name).toBeGreaterThanOrEqual(kjv[i].verses);
			for (const id of ['bsb', 'web']) expect(await topicsInBook(id, book.index), `${id} ${book.name}`).toEqual(kjv);
			for (const id of ['asv', 'ylt', 'dby', 'wbs', 'rv1909', 'bes', 'nlt']) expect(await topicsInBook(id, book.index)).toEqual([]);
			links += kjv.length;
			if (kjv.length) books++;
		}
		expect(books).toBe(57);
		expect(links).toBe(641);
		expect((await topicsInBook('kjv', 18)).length).toBe(41);
	});
});
