/**
 * The chapter index behind a chapter page's topic links: which topics list verses of a chapter,
 * and which verses, from topics.json alone.
 */
import { describe, expect, it } from 'vitest';
import { BOOKS } from '#lib/read/books.js';
import { TOPIC_TRANSLATIONS, topics, topicsInChapter, verseNumbers } from './index';

describe('verseNumbers', () => {
	it('names one verse, a run and a list, a run as one', () => {
		expect(verseNumbers([3])).toBe('verse 3');
		expect(verseNumbers([6, 7])).toBe('verses 6–7');
		expect(verseNumbers([3, 11])).toBe('verses 3 and 11');
		expect(verseNumbers([7, 8, 19])).toBe('verses 7–8 and 19');
		expect(verseNumbers([1, 4, 5, 6, 9])).toBe('verses 1, 4–6 and 9');
	});
});

describe('topicsInChapter', () => {
	it("lists every topic's every verse once, under its own chapter", async () => {
		const pairs: string[] = [];
		for (const book of BOOKS) {
			for (let chapter = 1; chapter <= book.chapters; chapter++) {
				for (const t of await topicsInChapter('kjv', book.index, chapter)) {
					for (const verse of t.verses) pairs.push(`${t.topic.slug} ${book.index}:${chapter}:${verse}`);
				}
			}
		}
		const listed = (await topics()).flatMap((t) =>
			t.verses.map((v) => `${t.slug} ${v.book_index}:${v.chapter}:${v.verse}`)
		);
		expect(pairs.sort()).toEqual(listed.sort());
	});

	it('orders the topics by their first verse, then as topics.json does, and each one’s verses', async () => {
		const psalm119 = (await topicsInChapter('kjv', 18, 119)).map((t) => [t.topic.slug, t.verses]);
		expect(psalm119).toEqual([
			['temptation', [11]],
			['strength', [28]],
			['grief', [50]],
			['comfort', [50, 76]],
			['sleep', [148]],
			['peace', [165]]
		]);
		// Money lists Philippians 4:19 before 4:11 and 12.
		const money = (await topicsInChapter('kjv', 49, 4)).find((t) => t.topic.slug === 'money');
		expect(money?.verses).toEqual([11, 12, 19]);
	});

	it('gives the same topics in each translation the topic pages print, and none in another', async () => {
		const slugs = async (id: string) => (await topicsInChapter(id, 18, 5)).map((t) => t.topic.slug);
		expect(await slugs('kjv')).toEqual(['prayer', 'protection', 'joy']);
		for (const id of ['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs', 'rv1909', 'bes', 'nlt']) {
			expect(await slugs(id), id).toEqual(TOPIC_TRANSLATIONS.includes(id) ? await slugs('kjv') : []);
		}
		expect(TOPIC_TRANSLATIONS).toContain('bsb');
		expect(TOPIC_TRANSLATIONS).not.toContain('web');
	});

	it('gives none for a chapter no topic lists a verse of', async () => {
		expect(await topicsInChapter('kjv', 18, 117)).toEqual([]);
	});
});
