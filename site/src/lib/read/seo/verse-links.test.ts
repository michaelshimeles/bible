/**
 * A chapter's page links to its verses' own pages, as the server renders it: what a search engine
 * reads before any script runs. The links are the pages the sitemaps list, no more and no fewer.
 */
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/+layout.server';
import ReadLayout from '../../../routes/read/+layout.svelte';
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

/** The verses nav's label and its links' addresses and words, if the page has one. */
function verseNav(html: string) {
	const navs = [...html.matchAll(/<nav\b[^>]*aria-label="(Verses in [^"]*)"[^>]*>([\s\S]*?)<\/nav>/g)];
	expect(navs.length).toBeLessThanOrEqual(1);
	if (!navs.length) return null;
	const [, label, body] = navs[0];
	const links = [...body.matchAll(/<a\b[^>]*\shref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({
		href: m[1],
		text: m[2].replace(/<[^>]+>/g, ''),
		shown: m[2].replace(/<span class="unseen[^"]*">[^<]*<\/span>/, '').replace(/<[^>]+>/g, '')
	}));
	return { label, links };
}

/** Every verse page the sitemaps list. */
let listed: Set<string>;

beforeAll(async () => {
	listed = new Set((await sitemaps()).filter((s) => s.file.startsWith('verses-')).flatMap((s) => s.paths));
}, 120_000);

/** The verse pages the sitemaps list under a chapter's address, in order. */
const listedUnder = (chapter: string) =>
	[...listed].filter((p) => p.startsWith(`${chapter}/`) && /^\d+$/.test(p.slice(chapter.length + 1)));

describe("a chapter's verse links", { timeout: 60_000 }, () => {
	it('1 John 4 (KJV) links to each of its 21 verse pages by number', async () => {
		const html = await page('kjv/1-john/4');
		const nav = verseNav(html)!;
		// Plain pages: following a link loads the page rather than the reader routing to it.
		expect(html).toMatch(/<nav\b[^>]*aria-label="Verses in 1 John 4"[^>]*\sdata-sveltekit-reload/);
		expect(nav.label).toBe('Verses in 1 John 4');
		expect(nav.links.map((l) => l.href)).toEqual(Array.from({ length: 21 }, (_, i) => `/read/kjv/1-john/4/${i + 1}`));
		// The number shows; the reference is the link's text for screen readers and search engines.
		expect(nav.links[0]).toEqual({ href: '/read/kjv/1-john/4/1', text: '1 John 4:1', shown: '1' });
		expect(nav.links[20].text).toBe('1 John 4:21');
	});

	it('links to exactly the verse pages the sitemaps list, long chapter and short', async () => {
		for (const path of ['kjv/psalms/119', 'kjv/psalms/117', 'kjv/psalms/127', 'bsb/matthew/17', 'web/matthew/18']) {
			const nav = verseNav(await page(path))!;
			const hrefs = nav.links.map((l) => l.href);
			expect(hrefs, path).toEqual(listedUnder(`/read/${path}`));
			expect(new Set(hrefs).size, path).toBe(hrefs.length);
		}
		expect(verseNav(await page('kjv/psalms/119'))!.links).toHaveLength(176);
		expect(verseNav(await page('kjv/psalms/117'))!.links).toHaveLength(2);
		// The BSB has no Matthew 17:21 (nor a page for it): its list skips from 20 to 22.
		const bsb = verseNav(await page('bsb/matthew/17'))!.links.map((l) => l.text);
		expect(bsb).toContain('Matthew 17:20');
		expect(bsb).not.toContain('Matthew 17:21');
		expect(bsb).toContain('Matthew 17:22');
	});

	it('carries no verse text, only references', async () => {
		const nav = verseNav(await page('kjv/psalms/127'))!;
		for (const [i, link] of nav.links.entries()) expect(link.text).toBe(`Psalm 127:${i + 1}`);
	});

	it('is left out where verses have no pages of their own, and on /read', async () => {
		for (const path of ['asv/psalms/117', 'ylt/john/3', 'rv1909/john/3', 'bes/psalms/23', '']) {
			const html = await page(path);
			expect(verseNav(html), path || '/read').toBeNull();
			expect([...listed].some((p) => html.includes(`href="${p}"`)), path || '/read').toBe(false);
		}
	});
});
