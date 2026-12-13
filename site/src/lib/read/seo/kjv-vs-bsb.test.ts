/**
 * /compare/kjv-vs-bsb as the server renders it: its <head>, the answer, the table and the verses
 * from the core, questions and answers that match the FAQPage word for word, the sources, and
 * the sitemap entry. Every fact the repository holds is checked against it.
 */
import { existsSync, readFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import type { ResolveOptions } from '@sveltejs/kit/hooks';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { handle } from '../../../hooks.server';
import { load } from '../../../routes/compare/kjv-vs-bsb/+page.server';
import Page from '../../../routes/compare/kjv-vs-bsb/+page.svelte';
import { versePath } from '../books';
import { core, type Core, type TranslationInfo } from '../core';
import { COMPARISONS } from './comparisons';
import { EBIBLE_IDS, SOURCES, VERSES } from './kjv-vs-bsb';
import { runsText } from './meta';
import { chapterVerses } from './pages';
import { sitePages } from './sitemap';

// hooks.server.ts hands the core the server's copies of its files, which only a running server
// can read; the tests read them from disk, as prerendering does.
vi.mock('../bundled', () => import('../node'));

const PATH = '/compare/kjv-vs-bsb';
const URL_ = `https://simplymybible.com${PATH}`;

type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;

const decode = (s: string) =>
	s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!);
const text = (html: string) =>
	decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')).trim();
/** Text without the spaces tags would add: an answer whose links sit inside its sentences. */
const inline = (html: string) => decode(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const section = (body: string, id: string) =>
	body.match(new RegExp(`<section[^>]*aria-labelledby="${id}"[^>]*>([\\s\\S]*?)</section>`))?.[1];
const hrefs = (html: string) => [...html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => decode(m[1]));
const meta = (head: string, attr: string, key: string) =>
	decode(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`).exec(head)?.[1] ?? '');
const graph = (head: string): { '@type': string; [k: string]: unknown }[] =>
	JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])['@graph'];

/** LICENSES/README.md's row for each bundled translation. */
const licenseRows = new Map(
	readFileSync('../LICENSES/README.md', 'utf8')
		.split('\n')
		.flatMap((line) => {
			const m = /^\| `([a-z0-9]+)` \|/.exec(line);
			return m ? [[m[1], line] as const] : [];
		})
);
const BIBLES = readFileSync('../LICENSES/bibles.md', 'utf8').replace(/\s+/g, ' ');

let c: Core;
let kjv: TranslationInfo;
let bsb: TranslationInfo;
let data: Data;
let head: string;
let body: string;

beforeAll(async () => {
	c = await core();
	[kjv, bsb] = await Promise.all(['kjv', 'bsb'].map((id) => c.load(id)));
	data = (await load({} as never)) as Data;
	const html = render(Page, { props: { data } as never });
	head = html.head;
	body = html.body;
}, 60_000);

describe('/compare/kjv-vs-bsb', () => {
	it('has a title, a description and a canonical address of its own', () => {
		const title = decode(head.match(/<title>([^<]*)<\/title>/)![1]);
		expect(title).toBe('KJV vs BSB: Side-by-Side Bible Comparison | Simply My Bible');
		expect(title.length).toBeLessThanOrEqual(60);
		const description = meta(head, 'name', 'description');
		expect(description).toBe(data.meta.description);
		expect(description.length).toBeLessThanOrEqual(155);
		expect(description).toMatch(/^The King James Version and the Berean Standard Bible compared: 10 verses side by side/);
		expect(description.endsWith('…')).toBe(false);
		expect(head).toContain(`<link rel="canonical" href="${URL_}"`);
		expect(meta(head, 'property', 'og:url')).toBe(URL_);
		expect(meta(head, 'property', 'og:title')).toBe(title);
		expect(meta(head, 'property', 'og:description')).toBe(description);
		expect(meta(head, 'property', 'og:image')).toBe('https://simplymybible.com/og.jpg');
		expect(head).not.toContain('noindex');
		const page = graph(head).find((n) => n['@type'] === 'WebPage')!;
		expect(page).toMatchObject({ '@id': URL_, url: URL_, name: title, description, inLanguage: 'en' });
		const crumbs = graph(head).find((n) => n['@type'] === 'BreadcrumbList')!.itemListElement as { name: string; item: string }[];
		expect(crumbs.map((c) => [c.name, c.item])).toEqual([
			['Home', 'https://simplymybible.com/'],
			['KJV vs BSB', URL_]
		]);
	});

	it("is set like the reader's other plain pages, in English", async () => {
		const html = '<html lang="en"><head></head><body></body></html>';
		const event = { url: new URL(URL_), params: {} } as unknown as RequestEvent;
		const resolve = async (_: RequestEvent, opts?: ResolveOptions) =>
			new Response((await opts?.transformPageChunk?.({ html, done: true })) ?? html);
		expect(await (await handle({ event, resolve })).text()).toContain(
			'<html lang="en" data-read data-theme="light" data-accent="ink">'
		);
	});

	it('opens with its heading and a short answer, from the repository and its sources', () => {
		expect(text(body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1])).toBe('KJV vs BSB');
		const answer = text(body.match(/<p class="answer[^"]*">([\s\S]*?)<\/p>/)![1]);
		expect(answer).toBe(data.answer);
		expect(answer.split(/(?<=\.) /)).toHaveLength(3);
		// The KJV's text and its dialect are eBible.org's (LICENSES/bibles.md), its first edition
		// Bridwell Library's (SOURCES); the BSB's dedication is in LICENSES/README.md.
		expect(answer).toContain(`its ${kjv.year} standardized text`);
		expect(BIBLES).toContain('using the standardized text of 1769');
		expect(BIBLES).toContain('Dialect: archaic British');
		expect(SOURCES.bridwell.about).toContain('1611');
		expect(licenseRows.get('bsb')).toContain('on April 30, 2023');
		expect(body.indexOf('class="answer')).toBeLessThan(body.indexOf('aria-labelledby="table"'));
	});

	it('has a table of what the core and LICENSES/README.md say of each', () => {
		const table = section(body, 'table')!;
		expect(hrefs(table.match(/<thead[\s\S]*?<\/thead>/)![0])).toEqual(['/read/kjv', '/read/bsb']);
		const rows = [...table.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)![1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, r]) =>
			[...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => text(m[1]))
		);
		expect(rows).toEqual([
			['Full name', 'King James Version', 'Berean Standard Bible'],
			['Abbreviation', 'KJV', 'BSB'],
			['Language', 'English', 'English'],
			['Edition', '1769', '2023'],
			['Licence', 'Public Domain (outside the United Kingdom)', 'Public Domain (dedicated April 30, 2023)'],
			['Words of Christ in red', 'Yes', 'No'],
			['Text on this site', 'eBible.org, eng-kjv2006', 'eBible.org, engbsb']
		]);
		for (const t of [kjv, bsb]) {
			expect(licenseRows.get(t.id), t.id).toContain(`\`${EBIBLE_IDS[t.id]}\``);
			expect(licenseRows.get(t.id), t.id).toContain(String(t.year));
			expect(licenseRows.get(t.id), t.id).toContain('| Public domain |');
		}
		expect([kjv.redLetters, bsb.redLetters]).toEqual([true, false]);
	});

	it("sets 10 verses side by side, their text the core's, each linked to its page in both", () => {
		const shown = section(body, 'verses')!;
		expect(text(shown.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)![1])).toBe('10 verses side by side');
		const items = [...shown.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => ({
			label: text(li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)![1]),
			texts: [...li.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(([, dt, dd]) => ({
				abbrev: text(dt),
				href: hrefs(dt)[0],
				text: inline(dd)
			}))
		}));
		expect(items.map((i) => i.label)).toEqual([
			'Genesis 1:1',
			'Psalm 23:1',
			'Proverbs 3:5',
			'Isaiah 40:31',
			'Jeremiah 29:11',
			'Matthew 6:33',
			'John 3:16',
			'Romans 8:28',
			'Philippians 4:13',
			'2 Timothy 3:16'
		]);
		items.forEach((item, i) => {
			const ref = VERSES[i];
			const index = c.books[ref.book].firstChapter + ref.chapter - 1;
			expect(item.texts, item.label).toEqual(
				[kjv, bsb].map((t) => ({
					abbrev: t.abbrev,
					href: versePath(c.books, t.id, index, ref.verse),
					text: runsText(c.verse(t.id, ref)!.runs)
				}))
			);
			// Each a verse page the build prerenders and the sitemaps list (pages.ts).
			for (const t of [kjv, bsb]) expect(chapterVerses(c, t.id, index), `${t.id} ${item.label}`).toContain(ref.verse);
			expect(item.texts[0].href).toMatch(/^\/read\/kjv\//);
			expect(item.texts[1].href).toMatch(/^\/read\/bsb\//);
		});
		expect(items[0].texts[0].href).toBe('/read/kjv/genesis/1/1');
		expect(items[0].texts[1].href).toBe('/read/bsb/genesis/1/1');
		// No verse is typed into the code: the words come from the core when the page is built.
		const source = readFileSync('src/lib/read/seo/kjv-vs-bsb.ts', 'utf8') + readFileSync('src/routes/compare/kjv-vs-bsb/+page.svelte', 'utf8');
		for (const item of items) for (const t of item.texts) expect(source).not.toContain(t.text.slice(0, 30));
	});

	it('answers its questions on the page in the same words as its FAQPage', () => {
		const shown = section(body, 'faq')!;
		const visible = [...shown.matchAll(/<div class="qa[^"]*">\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map(([, q, a]) => ({
			question: inline(q),
			answer: inline(a)
		}));
		expect(visible.length).toBeGreaterThanOrEqual(3);
		expect(visible.length).toBeLessThanOrEqual(5);
		const faq = graph(head).find((n) => n['@type'] === 'FAQPage')!;
		expect(faq['@id']).toBe(`${URL_}#faq`);
		const listed = (faq.mainEntity as { name: string; acceptedAnswer: { text: string } }[]).map((q) => ({
			question: q.name,
			answer: q.acceptedAnswer.text
		}));
		expect(listed).toEqual(visible);
		expect(listed.map((q) => q.question)).toEqual([
			'Is the BSB public domain?',
			'Is the KJV public domain?',
			'When was the KJV first published?',
			'Is the BSB a word-for-word translation?',
			'Can I read the KJV and the BSB on Simply My Bible?'
		]);
	});

	it("quotes the repository's copies of eBible.org's statements as they are", () => {
		const answers = section(body, 'faq')!;
		const kjvAnswer = inline(answers.match(/Is the KJV public domain\?<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/)![1]);
		const quote = kjvAnswer.match(/"([^"]+)"/)![1];
		expect(BIBLES).toContain(quote);
		for (const holder of ['Cambridge University Press', 'Oxford University Press', 'Collins']) {
			expect(kjvAnswer).toContain(holder);
			expect(BIBLES).toContain(holder);
		}
		expect(licenseRows.get('bsb')).toContain('BSB Publishing / the Berean Bible Translation Committee on April 30, 2023');
	});

	it('links each source it quotes, and no other site', () => {
		const sources = Object.values(SOURCES);
		const listed = section(body, 'sources')!;
		expect(hrefs(listed)).toEqual(sources.map((s) => s.href));
		expect(sources.map((s) => s.href)).toContain('https://berean.bible/terms.htm');
		expect(sources.map((s) => s.href)).toContain('https://github.com/michaelshimeles/bible/blob/main/LICENSES/bibles.md');
		const main = body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1];
		const external = hrefs(main).filter((h) => /^https?:/.test(h));
		for (const href of external) expect(sources.map((s) => s.href), href).toContain(href);
		// The FAQ links the source of each quote and the site's own pages.
		expect(hrefs(section(body, 'faq')!)).toEqual([
			SOURCES.terms.href,
			SOURCES.bibles.href,
			SOURCES.bridwell.href,
			SOURCES.faq.href,
			'/read/kjv',
			'/read/bsb',
			'/download'
		]);
		expect(existsSync('src/routes/(site)/download/+page.svelte')).toBe(true);
	});

	it('in facts only: no rankings or judgements of either translation', () => {
		let words = text(body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1]);
		for (const name of [kjv.name, bsb.name]) words = words.replaceAll(name, '');
		// The Berean Bible FAQ's own words about its tiers are a quote, not the site's.
		words = words.replace(/"The Berean Bible lies[^"]*"/, '');
		expect(words).not.toMatch(
			/\b(best|better|most|popular|famous|beloved|trusted|accurate|accuracy|reliable|faithful|literal|literally|readable|easy|easier|simple|simplest|greatest|finest|oldest|original|manuscripts?)\b/i
		);
	});

	it("is in the sitemap of the site's own pages, with a route for every comparison page", () => {
		const pages = sitePages(c);
		expect(pages.filter((p) => p === PATH)).toHaveLength(1);
		expect(COMPARISONS.map((p) => p.path)).toEqual([PATH, '/compare/asv-vs-kjv', '/compare/kjv-vs-web']);
		for (const p of COMPARISONS) expect(existsSync(`src/routes${p.path}/+page.svelte`), p.path).toBe(true);
		for (const p of COMPARISONS) expect(pages, p.path).toContain(p.path);
	});
});
