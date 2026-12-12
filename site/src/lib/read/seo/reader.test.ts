import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/+layout.server';
import ReadLayout from '../../../routes/read/+layout.svelte';
import { core } from '../core';
import { sitemaps } from './sitemap';

type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;
const read = (params: Record<string, string>) =>
	load({ params } as unknown as Parameters<typeof load>[0]) as Promise<Data>;

describe('/read', () => {
	it('names itself as canonical and describes the reader and its translations', async () => {
		const data = await read({});
		expect(data.restore).toBe(true);
		expect(data.path).toBe('/read');
		expect(data.title).toBe('Read the Bible Online Free – 9 Translations | Simply My Bible');
		expect(data.description).toBe(
			'Read the Bible free online in 9 translations: KJV, WEB, BSB, ASV, YLT, DBY, WBS, RV1909 and BES. No account needed; it works offline.'
		);
		expect(data.description.length).toBeLessThanOrEqual(155);
		for (const t of data.translations) expect(data.description).toContain(t.abbrev);
		expect(data.crumbs).toEqual([
			{ name: 'Home', path: '/' },
			{ name: 'Read online', path: '/read' }
		]);
		expect(data.type).toBe('website');
	});

	it('still carries John 1 (KJV) to show until the saved place loads', async () => {
		const data = await read({});
		expect(data.translation).toBe('kjv');
		expect(data.label).toBe('John 1');
		expect(data.content.blocks.length).toBeGreaterThan(0);
	});

	it("leaves a chapter's page as it was", async () => {
		const data = await read({ translation: 'kjv', book: 'john', chapter: '1' });
		expect(data.restore).toBe(false);
		expect(data.path).toBe('/read/kjv/john/1');
		expect(data.title).toBe('John 1 KJV – Read the Full Chapter | Simply My Bible');
		expect(data.crumbs.at(-1)).toEqual({ name: '1', path: '/read/kjv/john/1' });
		expect(data.type).toBeUndefined();
	});

	it('is listed in the sitemap of pages', { timeout: 60_000 }, async () => {
		const pages = (await sitemaps()).find((s) => s.file === 'pages.xml')!;
		expect(pages.paths).toContain('/read');
		expect(new Set(pages.paths).size).toBe(pages.paths.length);
	});
});

describe("a chapter's page, as the server renders it", () => {
	const nothing = createRawSnippet(() => ({ render: () => '<span></span>' }));
	const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
	/** The page's body without Svelte's comments. */
	const body = (data: Data) =>
		render(ReadLayout, { props: { data, children: nothing } as never }).body.replace(/<!--[\s\S]*?-->/g, '');
	/** The h1 and the line after it: the translation, linked to its page. */
	const HEAD = /<h1[^>]*>(.*?)<\/h1>\s*<p class="version[^"]*"><a href="([^"]*)"[^>]*>([^<]*)<\/a><\/p>/;

	it('names its translation under the h1, as a verse page does, linked to the translation’s page', { timeout: 120_000 }, async () => {
		const c = await core();
		const named: Record<string, string> = {};
		for (const id of c.bundled) {
			const data = await read({ translation: id, book: '1-john', chapter: '4' });
			const info = c.info(id)!;
			const head = HEAD.exec(body(data));
			expect(head, id).not.toBeNull();
			const [, h1, href, version] = head!;
			// The h1 still names just the chapter, as the title does.
			expect(text(h1), id).toBe(data.label);
			expect(href, id).toBe(`/read/${id}`);
			expect(version, id).toBe(`${info.name} (${info.abbrev})`);
			named[id] = version;
		}
		expect(named).toMatchObject({
			kjv: 'King James Version (KJV)',
			web: 'World English Bible (WEB)',
			rv1909: 'Reina-Valera 1909 (RV1909)',
			bes: 'La Biblia en Español Sencillo (BES)'
		});
	});

	it('names it under a first chapter’s head and a psalm’s too', { timeout: 60_000 }, async () => {
		for (const [book, chapter, h1] of [
			['james', '1', 'James 1'],
			['psalms', '5', 'Psalm 5']
		]) {
			const html = body(await read({ translation: 'kjv', book, chapter }));
			const head = /<header class="head[^"]*">(.*?)<\/header>/.exec(html)![1];
			expect(text(/<h1[^>]*>(.*?)<\/h1>/.exec(head)![1])).toBe(h1);
			expect(head).toMatch(/<p class="version[^"]*"><a href="\/read\/kjv"[^>]*>King James Version \(KJV\)<\/a><\/p>$/);
		}
	});
});
