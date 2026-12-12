import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { load } from '../../routes/topics/[slug]/+page';
import Page from '../../routes/topics/[slug]/+page.svelte';
import type { PageData } from '../../routes/topics/[slug]/$types';
import { SITE_URL } from '../config';
import { core } from '../read/core';
import { runsText } from '../read/seo/meta';
import { sitemaps } from '../read/seo/sitemap';
import { TOPIC_TRANSLATIONS, topics } from './index';
import { listed, passageRef, passages, summary } from './page';

const page = (slug: string) => load({ params: { slug } } as unknown as Parameters<typeof load>[0]) as Promise<PageData>;

const at = (book: number, chapter: number, verse: number) => ({ book, chapter, verse });
const where = (run: { book: number; chapter: number; verse: number }[]) => run.map((v) => `${v.book}:${v.chapter}:${v.verse}`);

const KJV_BSB = [
	{ name: 'King James Version', abbrev: 'KJV' },
	{ name: 'Berean Standard Bible', abbrev: 'BSB' }
];

describe('passages', () => {
	it("puts verses in the Bible's order and joins only verses that follow one another in a chapter", () => {
		const runs = passages([
			at(57, 10, 25),
			at(5, 1, 9),
			at(57, 10, 24),
			at(44, 8, 39),
			at(44, 8, 38),
			at(44, 15, 4),
			at(44, 8, 41)
		]);
		expect(runs.map(where)).toEqual([['5:1:9'], ['44:8:38', '44:8:39'], ['44:8:41'], ['44:15:4'], ['57:10:24', '57:10:25']]);
	});

	it("doesn't join the last verse of one chapter to the first of the next", () => {
		expect(passages([at(18, 23, 6), at(18, 24, 1)]).map(where)).toEqual([['18:23:6'], ['18:24:1']]);
	});
});

describe('passageRef', () => {
	it('names a single verse as it is and a passage by its first and last verse', () => {
		expect(passageRef({ ref: 'Joshua 1:9', verse: 9 }, { verse: 9 })).toBe('Joshua 1:9');
		expect(passageRef({ ref: 'Psalm 121:1', verse: 1 }, { verse: 2 })).toBe('Psalm 121:1–2');
	});
});

describe('listed', () => {
	it('joins one, two and more items', () => {
		expect(listed(['a'])).toBe('a');
		expect(listed(['a', 'b'])).toBe('a and b');
		expect(listed(['a', 'b', 'c'])).toBe('a, b and c');
	});
});

describe('summary', () => {
	const v = (book: number, bookName: string) => ({ book, bookName, newTestament: book >= 39 });

	it('counts verses, books and each testament, and names the book with the most', () => {
		expect(summary([v(18, 'Psalms'), v(18, 'Psalms'), v(22, 'Isaiah'), v(44, 'Romans')], KJV_BSB)).toBe(
			'4 verses from 3 books of the Bible: 3 from the Old Testament and 1 from the New Testament. Psalms has the most, with 2. Each is printed in the King James Version (KJV) and the Berean Standard Bible (BSB), with a link to its chapter.'
		);
	});

	it('names every book that ties for the most, and none when no book has more than one', () => {
		expect(summary([v(19, 'Proverbs'), v(18, 'Psalms'), v(19, 'Proverbs'), v(18, 'Psalms')], KJV_BSB)).toContain(
			'all from the Old Testament. Psalms and Proverbs have the most, with 2 each.'
		);
		expect(summary([v(42, 'John'), v(44, 'Romans')], KJV_BSB)).toMatch(
			/^2 verses from 2 books of the Bible: all from the New Testament\. Each/
		);
	});

	it('names the book when there is only one, and fits one translation', () => {
		expect(summary([v(19, 'Proverbs'), v(19, 'Proverbs')], [KJV_BSB[0]])).toBe(
			'2 verses from Proverbs. Each is printed in the King James Version (KJV), with a link to its chapter.'
		);
	});
});

describe('/topics/<slug>', () => {
	it("sets out Encouragement's verses by testament, joining Hebrews 10:24–25 and linking each verse and chapter", async () => {
		const data = await page('encouragement');
		expect(data.meta.title).toBe('27 Encouraging Bible Verses (KJV & BSB) | Simply My Bible');
		expect(data.heading).toBe('Bible Verses About Encouragement');
		expect(data.summary).toBe(
			'27 verses from 17 books of the Bible: 11 from the Old Testament and 16 from the New Testament. Psalms has the most, with 4. Each is printed in the King James Version (KJV) and the Berean Standard Bible (BSB), with a link to its chapter.'
		);
		expect(data.sections.map((s) => [s.name, s.count])).toEqual([
			['Old Testament', 11],
			['New Testament', 16]
		]);
		const refs = data.sections.flatMap((s) => s.passages.map((p) => p.ref));
		expect(refs.slice(0, 4)).toEqual(['Deuteronomy 31:6', 'Joshua 1:9', 'Psalm 31:24', 'Psalm 55:22']);
		expect(refs).toContain('Psalm 121:1–2');
		expect(refs.at(-1)).toBe('Hebrews 10:24–25');

		const joshua = data.sections[0].passages[1];
		expect(joshua.href).toBe('/read/kjv/joshua/1#v9');
		expect(joshua.texts.map((t) => [t.abbrev, t.href, t.label])).toEqual([
			['KJV', '/read/kjv/joshua/1/9', 'Joshua 1:9 in the KJV'],
			['BSB', '/read/bsb/joshua/1/9', 'Joshua 1:9 in the BSB']
		]);

		const hebrews = data.sections[1].passages.at(-1)!;
		expect(hebrews.href).toBe('/read/kjv/hebrews/10#v24');
		expect(hebrews.texts[1].href).toBe('/read/bsb/hebrews/10#v24');
		expect(hebrews.texts[1].verses.map((v) => [v.number, v.href, v.label])).toEqual([
			[24, '/read/bsb/hebrews/10/24', 'Hebrews 10:24 in the BSB'],
			[25, '/read/bsb/hebrews/10/25', 'Hebrews 10:25 in the BSB']
		]);
	});

	it('lists every verse of every topic exactly once, and keeps its title and description', async () => {
		const all = await topics();
		expect(all).toHaveLength(50);
		for (const topic of all) {
			const data = await page(topic.slug);
			expect(data.meta.title).toBe(topic.title);
			expect(data.meta.description).toBe(topic.description);
			const shown = data.sections.flatMap((s) => s.passages.flatMap((p) => p.texts[0].verses.map((v) => v.label)));
			expect([...shown].sort()).toEqual(topic.verses.map((v) => `${v.ref} in the KJV`).sort());
			expect(data.sections.reduce((n, s) => n + s.count, 0)).toBe(topic.verses.length);
			expect(data.summary).toMatch(new RegExp(`^${topic.verses.length} verses from `));
		}
	});
});

describe("a topic page's title and description", () => {
	const BRAND = ' | Simply My Bible';
	/** What a title says about its translations: both, the KJV alone, or nothing, longest first. */
	const TAGS = [' (KJV & BSB)', ' (KJV)', ''];

	it('are unique, and start with the number of verses the page lists', async () => {
		const all = await topics();
		expect(new Set(all.map((t) => t.title)).size).toBe(all.length);
		expect(new Set(all.map((t) => t.description)).size).toBe(all.length);
		for (const t of all) {
			expect(t.title, t.slug).toMatch(new RegExp(`^${t.verses.length} [^|]*Bible Verses[^|]*\\| Simply My Bible$`));
			expect(t.description, t.slug).toMatch(new RegExp(`^${t.verses.length} \\S`));
			expect(t.description, t.slug).toContain('in the KJV and BSB');
		}
	});

	it('fit a search result: 155 characters, and 60 with the translations named as far as they fit', async () => {
		for (const t of await topics()) {
			expect(t.description.length, t.slug).toBeLessThanOrEqual(155);
			const tag = TAGS.find((v) => t.title.endsWith(`${v}${BRAND}`))!;
			const head = t.title.slice(0, t.title.length - tag.length - BRAND.length);
			const fits = TAGS.map((v) => `${head}${v}${BRAND}`).find((x) => x.length <= 60) ?? `${head}${BRAND}`;
			expect(t.title, t.slug).toBe(fits);
		}
		// Only a title whose words run past 60 characters on their own.
		const long = (await topics()).filter((t) => t.title.length > 60);
		expect(long.map((t) => [t.slug, t.title])).toEqual([
			['gratitude', '27 Bible Verses About Gratitude and Thankfulness | Simply My Bible']
		]);
	});

	it("quotes only the words of the page's own verses", async () => {
		const c = await core();
		await Promise.all(TOPIC_TRANSLATIONS.map((id) => c.load(id)));
		const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		let quotes = 0;
		for (const t of await topics()) {
			const texts = t.verses.flatMap((v) =>
				TOPIC_TRANSLATIONS.map((id) => runsText(c.verse(id, { book: v.book_index, chapter: v.chapter, verse: v.verse })!.runs))
			);
			for (const [, quote] of t.description.matchAll(/"([^"]+)"/g)) {
				quotes++;
				// "…" stands for words left out.
				const parts = quote.replace(/[.,;:!?]+$/, '').split('…').map((part) => escape(part.trim().replace(/[,;:]$/, '')));
				const words = new RegExp(parts.join('.*'), 'i');
				expect(texts.some((text) => words.test(text)), `${t.slug}: "${quote}"`).toBe(true);
			}
		}
		expect(quotes).toBe(5);
	});
});

describe("a topic page's JSON-LD", () => {
	it('lists the verses the page shows, in its order, each with its own KJV page from the sitemaps', async () => {
		const kjv = new Set((await sitemaps()).filter((s) => s.file.startsWith('verses-kjv-')).flatMap((s) => s.paths));
		expect(kjv.size).toBe(31_102);
		for (const topic of await topics()) {
			const data = await page(topic.slug);
			const { head, body } = render(Page, { props: { data } as never });
			const scripts = [...head.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)];
			expect(scripts).toHaveLength(1);
			const graph: Record<string, any>[] = JSON.parse(scripts[0][1])['@graph'];
			const list = graph.find((n) => n['@type'] === 'ItemList')!;
			const url = `${SITE_URL}/topics/${topic.slug}`;
			expect(graph.find((n) => n['@type'] === 'WebPage')).toMatchObject({ '@id': url, mainEntity: { '@id': `${url}#verses` } });
			expect(list['@id']).toBe(`${url}#verses`);
			expect(list.name).toBe(body.match(/<h1[^>]*>([^<]*)<\/h1>/)![1]);

			// Every verse's link to its own KJV page, in the page's order: a verse's number in a
			// passage, or the "KJV" beside a verse on its own.
			const links = body.matchAll(/<a href="(\/read\/kjv\/[a-z0-9-]+\/\d+\/\d+)" aria-label="([^"]+) in the KJV"[^>]*>/g);
			const shown = [...links].map(([, path, ref]) => ({ path, ref }));
			expect(shown.map((v) => v.ref).sort(), topic.slug).toEqual(topic.verses.map((v) => v.ref).sort());
			expect(list.numberOfItems).toBe(topic.verses.length);
			expect(list.itemListElement).toEqual(
				shown.map((v, i) => ({ '@type': 'ListItem', position: i + 1, name: v.ref, url: `${SITE_URL}${v.path}` }))
			);
			for (const v of shown) expect(kjv.has(v.path), `${topic.slug}: ${v.path}`).toBe(true);
		}
	}, 60_000);
});
