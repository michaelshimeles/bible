/**
 * A Spanish translation's pages speak Spanish to search engines (spanish.ts): <html lang="es">,
 * titles and descriptions in Spanish, and JSON-LD to match, on the translation's page and on its
 * books', chapters' and verses'. The English translations' pages keep the <html> tag and the
 * <head> they had: the snapshots in __snapshots__/english were rendered from main on 2026-12-09,
 * before the change. Svelte's hydration comments are left out, as no search engine reads them.
 */
import { readFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import type { ResolveOptions } from '@sveltejs/kit/hooks';
import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { handle } from '../../../hooks.server';
import { load as readerLoad } from '../../../routes/read/+layout.server';
import Reader from '../../../routes/read/+layout.svelte';
import { load as translationLoad } from '../../../routes/read/[translation]/+page';
import TranslationPage from '../../../routes/read/[translation]/+page@.svelte';
import { load as bookLoad } from '../../../routes/read/[translation]/[book]/+page';
import BookPage from '../../../routes/read/[translation]/[book]/+page@.svelte';
import { load as verseLoad } from '../../../routes/read/[translation]/[book]/[chapter]/[verse]/+page';
import VersePage from '../../../routes/read/[translation]/[book]/[chapter]/[verse]/+page@.svelte';
import { bookSlug } from '../books';
import { core, type Core } from '../core';
import { pageLanguage } from './meta';

// hooks.server.ts hands the core the server's copies of its files, which only a running server
// can read; the tests read them from disk, as prerendering does.
vi.mock('../bundled', () => import('../node'));

const APP_HTML = readFileSync('src/app.html', 'utf8');
const nothing = createRawSnippet(() => ({ render: () => '<span></span>' }));

/** The <html> tag and the theme colour app.html gets from hooks.server.ts for an address. */
async function htmlTag(path: string, params: Record<string, string>): Promise<string> {
	const event = { url: new URL(path, 'https://simplymybible.com'), params } as unknown as RequestEvent;
	const resolve = async (_: RequestEvent, opts?: ResolveOptions) =>
		new Response((await opts?.transformPageChunk?.({ html: APP_HTML, done: true })) ?? APP_HTML);
	const html = await (await handle({ event, resolve })).text();
	return [html.match(/<html[^>]*>/)![0], html.match(/<meta name="theme-color"[^>]*>/)![0]].join('\n');
}

/** What the page puts in the <head>, without Svelte's comments, one tag to a line. */
const tags = (html: string) =>
	html
		.replace(/<!--[\s\S]*?-->/g, '')
		.replace(/>\s*</g, '>\n<')
		.trim();

/** A page's load, given only its parameters (and somewhere to set headers). */
const loaded = (load: (event: never) => unknown, params: Record<string, string>) =>
	load({ params, setHeaders: () => {} } as never) as Promise<Record<string, unknown>>;

/** A reader page as the server renders it, from its address: /read, a translation, a book, a chapter or a verse. */
async function page(path: string) {
	const [translation, book, chapter, verse] = path.split('/').slice(2);
	const params = Object.fromEntries(Object.entries({ translation, book, chapter, verse }).filter(([, v]) => v)) as Record<
		string,
		string
	>;
	// render()'s head and body are getters, which spreading the result would leave behind.
	let html: { head: string; body: string };
	if (verse) html = render(VersePage as Component, { props: { data: await loaded(verseLoad, params) } });
	else if (book && !chapter) html = render(BookPage as Component, { props: { data: await loaded(bookLoad, params) } });
	else if (translation && !book)
		html = render(TranslationPage as Component, { props: { data: await loaded(translationLoad, params) } });
	else html = render(Reader, { props: { data: await loaded(readerLoad, params), children: nothing } as never });
	return { tag: await htmlTag(path, params), head: html.head, body: html.body };
}

const decode = (s: string) =>
	s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!);
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();

/** What a search engine reads in a page's <head>. */
function head(html: string) {
	const meta = (attr: string, key: string) =>
		decode(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(html)?.[1] ?? '') || undefined;
	const graph: { '@type': string; [key: string]: unknown }[] = JSON.parse(
		/<script type="application\/ld\+json">(.*?)<\/script>/.exec(html)![1]
	)['@graph'];
	const node = (type: string) => graph.find((n) => n['@type'] === type)!;
	return {
		title: decode(/<title>([^<]*)<\/title>/.exec(html)![1]),
		description: meta('name', 'description'),
		ogTitle: meta('property', 'og:title'),
		ogDescription: meta('property', 'og:description'),
		robots: meta('name', 'robots'),
		website: node('WebSite'),
		webPage: node('WebPage'),
		crumbs: (node('BreadcrumbList').itemListElement as { name: string }[]).map((c) => c.name)
	};
}

/** Words of the English titles and descriptions that have no place in a Spanish one. */
const ENGLISH = /\b(Read|Full|Chapters?|Book|Online|Free|Home|All|the|of|in)\b/;

describe("the English translations' pages", () => {
	const PAGES = [
		['read', '/read'],
		['read-kjv', '/read/kjv'],
		['read-kjv-john', '/read/kjv/john'],
		['read-kjv-john-3', '/read/kjv/john/3'],
		['read-kjv-john-3-16', '/read/kjv/john/3/16']
	];
	for (const [name, path] of PAGES) {
		it(`${path} keeps its <html> tag and <head>`, { timeout: 60_000 }, async () => {
			const p = await page(path);
			await expect(`${p.tag}\n${tags(p.head)}\n`).toMatchFileSnapshot(`__snapshots__/english/${name}.html`);
		});
	}
});

describe("a Spanish translation's pages", () => {
	let c: Core;

	beforeAll(async () => {
		c = await core();
		await Promise.all(c.bundled.map((id) => c.load(id)));
	}, 60_000);

	it('are in Spanish for a translation whose language is Spanish, whatever its id', () => {
		for (const language of ['es', 'es-419', 'es_ES', 'ES']) expect(pageLanguage({ language }), language).toBe('es');
		for (const language of ['en', 'en-US', 'fi', 'esu', '']) expect(pageLanguage({ language }), language).toBe('en');
		expect(pageLanguage(undefined)).toBe('en');
		expect(c.bundled.filter((id) => pageLanguage(c.info(id)) === 'es')).toEqual(['rv1909', 'bes']);
	});

	const PATHS = [
		'/read/rv1909',
		'/read/bes',
		'/read/rv1909/john',
		'/read/bes/psalms',
		'/read/rv1909/john/3',
		'/read/bes/psalms/23',
		'/read/rv1909/john/3/16',
		'/read/bes/psalms/23/1'
	];

	it('have <html lang="es">, a Spanish WebPage in their JSON-LD and the breadcrumbs they show', { timeout: 60_000 }, async () => {
		for (const path of PATHS) {
			const p = await page(path);
			const h = head(p.head);
			expect(p.tag, path).toBe(
				'<html lang="es" data-read data-theme="light" data-accent="ink">\n<meta name="theme-color" content="#ffffff" />'
			);
			expect(h.webPage.inLanguage, path).toBe('es');
			expect(h.webPage.name, path).toBe(h.title);
			expect(h.webPage.description, path).toBe(h.description);
			// The site is still an English one with pages in Spanish.
			expect(h.website.inLanguage, path).toBe('en');
			expect(h.crumbs[0], path).toBe('Inicio');
			expect(h.crumbs.join(' '), path).not.toMatch(ENGLISH);
			// The plain pages show their breadcrumbs (the reader's chapter pages have none to show).
			const depth = path.split('/').length;
			const shown = /<nav aria-label="Breadcrumb">([\s\S]*?)<\/nav>/.exec(p.body)?.[1];
			if (depth !== 5) expect(text(shown!), path).toBe(h.crumbs.join(' '));
			// A verse's link preview leads with the verse as its page names it; the others' with the title.
			const h1 = /<h1[^>]*>([^<]*)<\/h1>/.exec(p.body)?.[1];
			expect(h.ogTitle, path).toBe(depth === 6 ? `${h1} (${path.split('/')[2].toUpperCase()})` : h.title);
			expect(h.ogDescription, path).toBe(h.description);
			// No hreflang: another translation's page is a different text, not this page translated.
			expect(p.head, path).not.toContain('hreflang');
			expect(h.title, path).not.toMatch(ENGLISH);
			expect(h.description!.length, path).toBeLessThanOrEqual(155);
		}
	});

	it('have a translation page titled and described in Spanish, from what the core says of it', { timeout: 60_000 }, async () => {
		const rv = head((await page('/read/rv1909')).head);
		expect(rv.title).toBe('Reina-Valera 1909 (RV1909) – Leer la Biblia en línea gratis | Simply My Bible');
		expect(rv.description).toBe(
			'Reina-Valera 1909 (RV1909): lee gratis en línea los 66 libros de la Biblia en español. Texto de eBible.org, de dominio público.'
		);
		const bes = head((await page('/read/bes')).head);
		expect(bes.title).toBe('La Biblia en Español Sencillo (BES) – Leer la Biblia en línea gratis | Simply My Bible');
		expect(bes.description).toBe(
			'La Biblia en Español Sencillo (BES), edición de 2026: lee gratis en línea los 66 libros de la Biblia en español. Texto de eBible.org, de dominio público.'
		);
	});

	it('title and describe every book and chapter in Spanish, with the book as the translation names it', { timeout: 60_000 }, async () => {
		for (const id of ['rv1909', 'bes']) {
			const info = c.info(id)!;
			for (const book of c.books) {
				const name = c.bookName(id, book);
				const data = (await loaded(bookLoad, { translation: id, book: bookSlug(book) })) as {
					meta: { title: string; description: string };
				};
				expect(data.meta.title).toBe(`${name} – ${info.name} (${info.abbrev}) | Simply My Bible`);
				const count = book.chapters === 1 ? 'su único capítulo' : `sus ${book.chapters} capítulos`;
				expect(data.meta.description.startsWith(`Lee el libro de ${name} en la versión ${info.name}: ${count}, gratis en línea. `)).toBe(true);
				expect(data.meta.description.length).toBeLessThanOrEqual(155);
			}
		}
		const john3 = head((await page('/read/rv1909/john/3')).head);
		expect(john3.title).toBe('Juan 3 – Reina-Valera 1909 (RV1909) | Simply My Bible');
		expect(john3.description).toMatch(/^Juan 3 \(RV1909\): Y HABÍA un hombre de los Fariseos que se llamaba Nicodemo/);
		const psalm23 = head((await page('/read/bes/psalms/23')).head);
		expect(psalm23.title).toBe('Salmos 23 – La Biblia en Español Sencillo (BES) | Simply My Bible');
	});

	it('name the verse in Spanish on its page, in its title and in its preview', { timeout: 60_000 }, async () => {
		const p = await page('/read/rv1909/john/3/16');
		const h = head(p.head);
		expect(h.title).toBe('Juan 3:16 RV1909 – "Porque de tal manera…" | Simply My Bible');
		expect(h.ogTitle).toBe('Juan 3:16 (RV1909)');
		expect(h.description).toBe(
			'Porque de tal manera amó Dios al mundo, que ha dado á su Hijo unigénito, para que todo aquel que en él cree, no se pierda, mas tenga vida eterna.'
		);
		expect(h.crumbs).toEqual(['Inicio', 'RV1909', 'Juan', '3', '16']);
		expect(p.body).toMatch(/<h1[^>]*>Juan 3:16<\/h1>/);
		expect(text(p.body)).toContain('Read the whole of Juan 3');
		// The RV1909's verses still have no page of their own in search results (meta.ts VERSE_PAGES).
		expect(h.robots).toBe('noindex');
	});
});
