/**
 * A chapter's page links to the topic pages that list its verses, as the server renders it: what a
 * search engine reads before any script runs. The links name each topic and which verses it lists,
 * never the verses' words.
 */
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/+layout.server';
import ReadLayout from '../../../routes/read/+layout.svelte';
import { topics, type Topic } from '#lib/topics/index.js';
import { sitemaps } from './sitemap';

type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;
const nothing = createRawSnippet(() => ({ render: () => '<span></span>' }));

/** The server's HTML for a reader page: /read, or a chapter's (`kjv/psalms/119`). */
async function page(path = '') {
	const [translation, book, chapter] = path.split('/');
	const params = path ? { translation, book, chapter } : {};
	const data = (await load({ params } as unknown as Parameters<typeof load>[0])) as Data;
	return render(ReadLayout, { props: { data, children: nothing } as never }).body;
}

const words = (html: string) =>
	html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** The verse numbers in an item's words: "Comfort (verses 1–3 and 7)" gives 1, 2, 3 and 7. */
function numbers(text: string) {
	const list = /\((?:verse|verses) ([^)]*)\)$/.exec(text)![1];
	return list.split(/, | and /).flatMap((part) => {
		const [from, to = from] = part.split('–').map(Number);
		return Array.from({ length: to - from + 1 }, (_, i) => from + i);
	});
}

/** The topics nav's label, its words and its items, if the page has one. */
function topicNav(html: string) {
	const navs = [...html.matchAll(/<nav\b([^>]*)aria-label="(Topics in [^"]*)"([^>]*)>([\s\S]*?)<\/nav>/g)];
	expect(navs.length).toBeLessThanOrEqual(1);
	if (!navs.length) return null;
	const [, before, label, after, body] = navs[0];
	const items = [...body.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, li]) => {
		const a = /<a\b[^>]*\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/.exec(li)!;
		return { href: a[1], name: words(a[2]), text: words(li) };
	});
	return { label, reload: `${before}${after}`.includes('data-sveltekit-reload'), text: words(body), items };
}

let all: Topic[];
/** The topic pages the sitemaps list. */
let listed: Set<string>;

beforeAll(async () => {
	all = await topics();
	listed = new Set((await sitemaps()).filter((s) => s.file === 'topics.xml').flatMap((s) => s.paths));
}, 120_000);

describe("a chapter's topic links", { timeout: 60_000 }, () => {
	it('Psalm 5 (KJV) links to the three topics that list its verses, with the verses', async () => {
		const nav = topicNav(await page('kjv/psalms/5'))!;
		expect(nav.label).toBe('Topics in Psalm 5');
		// Plain pages: following a link loads the page rather than the reader routing to it.
		expect(nav.reload).toBe(true);
		expect(nav.items).toEqual([
			{ href: '/topics/prayer', name: 'Prayer', text: 'Prayer (verse 3)' },
			{ href: '/topics/protection', name: 'Protection', text: 'Protection (verse 11)' },
			{ href: '/topics/joy', name: 'Joy', text: 'Joy (verse 11)' }
		]);
		// Names and numbers only, no verse text.
		expect(nav.text).toBe('Topics in Psalm 5: Prayer (verse 3) Protection (verse 11) Joy (verse 11)');
	});

	it('Psalm 119, the longest chapter, links to its six', async () => {
		const nav = topicNav(await page('kjv/psalms/119'))!;
		expect(nav.items.map((i) => i.text)).toEqual([
			'Temptation (verse 11)',
			'Strength (verse 28)',
			'Grief and Loss (verse 50)',
			'Comfort (verses 50 and 76)',
			'Sleep (verse 148)',
			'Peace (verse 165)'
		]);
	});

	it('links only to topic pages that list the verses it names, and that the sitemaps list', async () => {
		for (const [path, book, chapter] of [
			['kjv/psalms/23', 18, 23],
			['bsb/romans/12', 44, 12],
			['kjv/colossians/3', 50, 3],
			['bsb/philippians/4', 49, 4]
		] as const) {
			const nav = topicNav(await page(path))!;
			expect(nav.items.length, path).toBeGreaterThan(0);
			for (const item of nav.items) {
				expect(listed.has(item.href), item.href).toBe(true);
				const topic = all.find((t) => `/topics/${t.slug}` === item.href)!;
				const here = topic.verses.filter((v) => v.book_index === book && v.chapter === chapter).map((v) => v.verse);
				expect(here.length, `${path} ${item.href}`).toBeGreaterThan(0);
				expect(numbers(item.text), `${path} ${item.href}`).toEqual([...here].sort((a, b) => a - b));
			}
			// Each topic that lists a verse of the chapter, once.
			const expected = all.filter((t) => t.verses.some((v) => v.book_index === book && v.chapter === chapter));
			expect(nav.items.map((i) => i.href).sort(), path).toEqual(expected.map((t) => `/topics/${t.slug}`).sort());
		}
	});

	it('is the same in the BSB as in the KJV', async () => {
		const kjv = topicNav(await page('kjv/1-john/4'))!;
		const bsb = topicNav(await page('bsb/1-john/4'))!;
		expect(bsb).toEqual(kjv);
		expect(kjv.items.map((i) => i.text)).toEqual(['Love (verses 7–8 and 19)', "God's Love (verses 9–10 and 16)", 'Fear (verse 18)']);
	});

	it('is left out where no topic lists a verse of the chapter, and on /read', async () => {
		for (const path of ['kjv/psalms/117', 'bsb/genesis/5', '']) {
			const html = await page(path);
			expect(topicNav(html), path || '/read').toBeNull();
			expect(html, path || '/read').not.toMatch(/href="\/topics\/[^"]/);
		}
	});

	it('is the same in the WEB as in the KJV', async () => {
		for (const path of ['psalms/5', 'john/3', 'romans/12', 'luke/17', 'obadiah/1']) {
			const kjv = topicNav(await page(`kjv/${path}`))!;
			expect(kjv, path).not.toBeNull();
			expect(topicNav(await page(`web/${path}`)), path).toEqual(kjv);
		}
	});

	it('is left out of the WEB’s Romans 14, which ends with the KJV’s Romans 16:25–27', async () => {
		expect(topicNav(await page('kjv/romans/14'))!.items.map((i) => i.text)).toEqual(['Death (verse 8)', 'Peace (verse 19)']);
		const html = await page('web/romans/14');
		expect(topicNav(html)).toBeNull();
		expect(html).not.toMatch(/href="\/topics\/[^"]/);
	});

	it('is left out in a translation without verse pages', async () => {
		for (const path of ['asv/psalms/5', 'ylt/john/3', 'dby/romans/12', 'wbs/psalms/23', 'rv1909/psalms/5', 'bes/psalms/5']) {
			const html = await page(path);
			expect(topicNav(html), path).toBeNull();
			expect(html, path).not.toMatch(/href="\/topics\/[^"]/);
		}
	});
});
