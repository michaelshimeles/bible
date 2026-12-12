/**
 * A book's page links to the topic pages that list its verses, as the server renders it: each
 * topic's name and how many of the book's verses it lists, never the verses' words.
 */
import type { Component } from 'svelte';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/[translation]/[book]/+page';
import BookPage from '../../../routes/read/[translation]/[book]/+page@.svelte';
import { topics, type Topic } from '#lib/topics/index.js';
import { sitemaps } from './sitemap';

/** The server's HTML for a book's page (`kjv/psalms`): its head and its body. */
async function page(path: string) {
	const [translation, book] = path.split('/');
	const data = await load({ params: { translation, book } } as unknown as Parameters<typeof load>[0]);
	const html = render(BookPage as Component, { props: { data } });
	return { head: html.head, body: html.body };
}

const words = (html: string) =>
	html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/<[^>]+>/g, ' ')
		.replace(/&#39;/g, "'")
		.replace(/\s+/g, ' ')
		.trim();

/** The topics nav's heading, its words and its items, if the page has one. */
function topicNav(html: string) {
	const navs = [...html.matchAll(/<nav\b[^>]*aria-labelledby="topics"[^>]*>([\s\S]*?)<\/nav>/g)];
	expect(navs.length).toBeLessThanOrEqual(1);
	if (!navs.length) return null;
	const body = navs[0][1];
	const heading = words(/<h2\b[^>]*id="topics"[^>]*>([\s\S]*?)<\/h2>/.exec(body)![1]);
	const items = [...body.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => {
		const a = /<a\b[^>]*\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(li)!;
		return { href: a[1], name: words(a[2]), text: words(li) };
	});
	return { heading, text: words(body), items };
}

/** "Prayer (3 verses)": the topic's name and how many. */
const count = (text: string) => Number(/\((\d+) verses?\)$/.exec(text)![1]);

let all: Topic[];
/** The topic pages the sitemaps list. */
let listed: Set<string>;

beforeAll(async () => {
	all = await topics();
	listed = new Set((await sitemaps()).filter((s) => s.file === 'topics.xml').flatMap((s) => s.paths));
}, 120_000);

describe("a book's topic links", { timeout: 60_000 }, () => {
	it('Obadiah (KJV) links to Pride, its one verse', async () => {
		const nav = topicNav((await page('kjv/obadiah')).body)!;
		expect(nav.heading).toBe('Topics in Obadiah');
		expect(nav.items).toEqual([{ href: '/topics/pride', name: 'Pride', text: 'Pride (1 verse)' }]);
		// Names and counts only, no verse text.
		expect(nav.text).toBe('Topics in Obadiah Pride (1 verse)');
	});

	it('Psalms lists all 41 of its topics, most verses first', async () => {
		const nav = topicNav((await page('kjv/psalms')).body)!;
		expect(nav.heading).toBe('Topics in Psalms');
		expect(nav.items).toHaveLength(41);
		expect(nav.items.slice(0, 3).map((i) => i.text)).toEqual(['Protection (19 verses)', 'Sleep (16 verses)', 'Depression (14 verses)']);
		const counts = nav.items.map((i) => count(i.text));
		expect(counts).toEqual([...counts].sort((a, b) => b - a));
	});

	it('links only to topic pages the sitemaps list, with the number of the book’s verses each lists', async () => {
		for (const [path, book] of [
			['kjv/john', 42],
			['bsb/john', 42],
			['web/john', 42],
			['kjv/psalms', 18],
			['web/romans', 44],
			['bsb/genesis', 0]
		] as const) {
			const nav = topicNav((await page(path)).body)!;
			expect(nav.heading, path).toMatch(/^Topics in /);
			for (const item of nav.items) {
				expect(listed.has(item.href), item.href).toBe(true);
				const topic = all.find((t) => `/topics/${t.slug}` === item.href)!;
				expect(count(item.text), `${path} ${item.href}`).toBe(topic.verses.filter((v) => v.book_index === book).length);
			}
			const expected = all.filter((t) => t.verses.some((v) => v.book_index === book));
			expect(nav.items.map((i) => i.href).sort(), path).toEqual(expected.map((t) => `/topics/${t.slug}`).sort());
		}
	});

	it('is the same in the BSB and the WEB as in the KJV', async () => {
		for (const book of ['psalms', 'john', 'obadiah', 'romans']) {
			const kjv = topicNav((await page(`kjv/${book}`)).body);
			expect(kjv, book).not.toBeNull();
			expect(topicNav((await page(`bsb/${book}`)).body), book).toEqual(kjv);
			expect(topicNav((await page(`web/${book}`)).body), book).toEqual(kjv);
		}
	});

	it('is left out of a book no topic lists a verse of, and in a translation without verse pages', async () => {
		for (const path of ['kjv/jonah', 'web/philemon', 'bsb/2-john', 'asv/psalms', 'ylt/john', 'dby/romans', 'wbs/obadiah', 'rv1909/psalms', 'bes/john']) {
			const { body } = await page(path);
			expect(topicNav(body), path).toBeNull();
			expect(body, path).not.toMatch(/href="\/topics\/[^"]/);
		}
	});

	it('leaves the head alone', async () => {
		const { head } = await page('kjv/psalms');
		expect(head).not.toMatch(/\/topics\//);
	});
});
