/**
 * /compare/kjv-vs-web as the server renders it: its <head>, the answer, the table and the verses
 * from the core, questions and answers that match the FAQPage word for word, the sources, and
 * the sitemap entry. Every fact the repository holds is checked against it, and the verses are
 * only those both translations number alike.
 */
import { existsSync, readFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import type { ResolveOptions } from '@sveltejs/kit/hooks';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { handle } from '../../../hooks.server';
import { load } from '../../../routes/compare/kjv-vs-web/+page.server';
import Page from '../../../routes/compare/kjv-vs-web/+page.svelte';
import { versePath } from '../books';
import { core, type Core, type TranslationInfo, type VerseRef } from '../core';
import { COMPARISONS } from './comparisons';
import { SOURCES } from './kjv-vs-web';
import { EBIBLE_IDS, plainText, sideBySide, VERSES } from './comparison-page';
import { runsText } from './meta';
import { chapterVerses, hasVersePages, verseHref } from './pages';
import { sitePages } from './sitemap';

// hooks.server.ts hands the core the server's copies of its files, which only a running server
// can read; the tests read them from disk, as prerendering does.
vi.mock('../bundled', () => import('../node'));

const PATH = '/compare/kjv-vs-web';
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
let web: TranslationInfo;
let data: Data;
let head: string;
let body: string;

beforeAll(async () => {
	c = await core();
	[kjv, web] = await Promise.all(['kjv', 'web'].map((id) => c.load(id)));
	data = (await load({} as never)) as Data;
	const html = render(Page, { props: { data } as never });
	head = html.head;
	body = html.body;
}, 60_000);

describe('/compare/kjv-vs-web', () => {
	it('has a title, a description and a canonical address of its own', () => {
		const title = decode(head.match(/<title>([^<]*)<\/title>/)![1]);
		expect(title).toBe('KJV vs WEB: Side-by-Side Bible Comparison | Simply My Bible');
		expect(title.length).toBeLessThanOrEqual(60);
		const description = meta(head, 'name', 'description');
		expect(description).toBe(data.meta.description);
		expect(description.length).toBeLessThanOrEqual(155);
		expect(description).toMatch(/^The King James Version and the World English Bible compared: 10 verses side by side/);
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
			['KJV vs WEB', URL_]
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
		expect(text(body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1])).toBe('KJV vs WEB');
		const shownAnswer = body.match(/<p class="answer[^"]*">([\s\S]*?)<\/p>/)![1];
		const answer = inline(shownAnswer);
		expect(answer).toBe(plainText(data.answer));
		expect(answer.split(/(?<=\.) /)).toHaveLength(3);
		// The KJV's first printing is Bridwell Library's and the WEB's history Wikipedia's, each
		// linked beside it; the KJV's text here is eBible.org's (LICENSES/bibles.md).
		expect(answer).toContain('first published in 1611, according to Bridwell Library, and the text here is its 1769 standardized text.');
		expect(answer).toContain(
			'is an updated revision of the 1901 American Standard Version in modern English, begun in 1994 and completed in 2020, according to Wikipedia.'
		);
		expect(hrefs(shownAnswer)).toEqual([SOURCES.bridwell.href, SOURCES.wikipedia.href]);
		expect(answer).toContain(`its ${kjv.year} standardized text`);
		expect(BIBLES).toContain('using the standardized text of 1769');
		// "Modern English" is the core's own line for the WEB (crates/core/src/bundled.rs).
		expect(web.description).toContain('modern English');
		expect(body.indexOf('class="answer')).toBeLessThan(body.indexOf('aria-labelledby="table"'));
	});

	it('has a table of what the core and LICENSES/README.md say of each', () => {
		const table = section(body, 'table')!;
		expect(hrefs(table.match(/<thead[\s\S]*?<\/thead>/)![0])).toEqual(['/read/kjv', '/read/web']);
		const rows = [...table.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)![1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, r]) =>
			[...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => text(m[1]))
		);
		expect(rows).toEqual([
			['Full name', 'King James Version', 'World English Bible'],
			['Abbreviation', 'KJV', 'WEB'],
			['Language', 'English', 'English'],
			['Edition', '1769', '2020'],
			['Licence', 'Public Domain (outside the United Kingdom)', 'Public Domain'],
			['Words of Christ in red', 'Yes', 'Yes'],
			['Text on this site', 'eBible.org, eng-kjv2006', 'eBible.org, engwebp']
		]);
		for (const t of [kjv, web]) {
			expect(licenseRows.get(t.id), t.id).toContain(`\`${EBIBLE_IDS[t.id]}\``);
			expect(licenseRows.get(t.id), t.id).toContain(String(t.year));
			expect(licenseRows.get(t.id), t.id).toContain('| Public domain |');
		}
		// The WEB's edition is eBible.org's 2020 stable text (LICENSES/README.md, LICENSES/bibles.md).
		expect(licenseRows.get('web')).toContain('World English Bible (2020 stable text, 66 books)');
		expect(BIBLES).toContain('2020 stable text edition');
		expect([kjv.redLetters, web.redLetters]).toEqual([true, true]);
	});

	it("sets 10 verses side by side, their text the core's, each linked to its verse page in both", () => {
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
		// Both translations have verse pages (VERSE_PAGES), so each link goes to the verse's own page,
		// which the build prerenders and the sitemaps list.
		expect(hasVersePages(c.bundled, kjv.id)).toBe(true);
		expect(hasVersePages(c.bundled, web.id)).toBe(true);
		items.forEach((item, i) => {
			const ref = VERSES[i];
			const index = c.books[ref.book].firstChapter + ref.chapter - 1;
			expect(item.texts, item.label).toEqual(
				[kjv, web].map((t) => ({
					abbrev: t.abbrev,
					href: verseHref(c.books, t.id, index, ref.verse),
					text: runsText(c.verse(t.id, ref)!.runs)
				}))
			);
			for (const [j, t] of [kjv, web].entries()) {
				expect(item.texts[j].href, `${t.id} ${item.label}`).toBe(versePath(c.books, t.id, index, ref.verse));
				expect(chapterVerses(c, t.id, index), `${t.id} ${item.label}`).toContain(ref.verse);
				// Each is the verse the translation numbers as its own, not one joined to the next.
				const v = c.verse(t.id, ref)!;
				expect([v.number, v.numberEnd], `${t.id} ${item.label}`).toEqual([ref.verse, ref.verse]);
			}
		});
		expect(items[0].texts.map((t) => t.href)).toEqual(['/read/kjv/genesis/1/1', '/read/web/genesis/1/1']);
		expect(items.find((i) => i.label === 'John 3:16')!.texts.map((t) => t.href)).toEqual(['/read/kjv/john/3/16', '/read/web/john/3/16']);
		// No verse is typed into the code: the words come from the core when the page is built.
		const source = ['src/lib/read/seo/kjv-vs-web.ts', 'src/lib/read/seo/comparison-page.ts', 'src/routes/compare/kjv-vs-web/+page.svelte']
			.map((f) => readFileSync(f, 'utf8'))
			.join('');
		for (const item of items) for (const t of item.texts) expect(source).not.toContain(t.text.slice(0, 30));
	});

	it('leaves out a verse the two number differently, and keeps one they number alike', () => {
		// The WEB has Romans 14:24, where the KJV's Romans 14 ends at 23 and has those words at 16:25,
		// which the WEB doesn't have. Neither verse is on the page; John 3:16, in both, is.
		const romans14v24: VerseRef = { book: 44, chapter: 14, verse: 24 };
		const romans16v25: VerseRef = { book: 44, chapter: 16, verse: 25 };
		const john3v16: VerseRef = { book: 42, chapter: 3, verse: 16 };
		expect(c.verse('kjv', romans14v24)).toBeFalsy();
		expect(c.verse('web', romans14v24)).toBeTruthy();
		expect(c.verse('kjv', romans16v25)).toBeTruthy();
		expect(c.verse('web', romans16v25)).toBeFalsy();
		expect(sideBySide(c, [kjv, web], [romans14v24, romans16v25, john3v16]).map((v) => v.label)).toEqual(['John 3:16']);
		expect(sideBySide(c, [web, kjv], [romans14v24, romans16v25, john3v16]).map((v) => v.label)).toEqual(['John 3:16']);
	});

	it('answers its questions on the page in the same words as its FAQPage', () => {
		const shown = section(body, 'faq')!;
		const visible = [...shown.matchAll(/<div class="qa[^"]*">\s*<h3[^>]*>([\s\S]*?)<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/g)].map(([, q, a]) => ({
			question: inline(q),
			answer: inline(a)
		}));
		expect(visible).toHaveLength(5);
		const faq = graph(head).find((n) => n['@type'] === 'FAQPage')!;
		expect(faq['@id']).toBe(`${URL_}#faq`);
		const listed = (faq.mainEntity as { name: string; acceptedAnswer: { text: string } }[]).map((q) => ({
			question: q.name,
			answer: q.acceptedAnswer.text
		}));
		expect(listed).toEqual(visible);
		expect(listed.map((q) => q.question)).toEqual([
			'Is the WEB public domain?',
			'Is the KJV public domain?',
			'When were the KJV and the WEB completed?',
			'What is the WEB based on?',
			'Can I read the KJV and the WEB on Simply My Bible?'
		]);
		// Both have verse pages, so the last answer says so.
		expect(listed[4].answer).toContain('open any verse on a page of its own');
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
		const webAnswer = inline(answers.match(/Is the WEB public domain\?<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/)![1]);
		expect(webAnswer).toContain('"The World English Bible is in the Public Domain. That means that it is not copyrighted."');
		expect(BIBLES).toContain(webAnswer.match(/"([^"]+)"/)![1]);
		// The trademark and the footnotes are LICENSES/README.md's and LICENSES/bibles.md's.
		expect(BIBLES).toContain('"World English Bible" is a Trademark of eBible.org.');
		expect(BIBLES).toContain('if you CHANGE the actual text of the World English Bible in any way, you not call the result the World English Bible');
		expect(licenseRows.get('web')).toContain('bible-rs does not alter the words (it only omits footnotes), so the name is kept.');
		expect(webAnswer).toContain('keeps the words and leaves out only the footnotes, as LICENSES/README.md notes.');
	});

	it('links each source it quotes, and no other site', () => {
		const sources = Object.values(SOURCES);
		const listed = section(body, 'sources')!;
		expect(hrefs(listed)).toEqual(sources.map((s) => s.href));
		expect(sources.map((s) => s.href)).toContain('https://en.wikipedia.org/wiki/World_English_Bible');
		expect(sources.map((s) => s.href)).toContain('https://github.com/michaelshimeles/bible/blob/main/LICENSES/bibles.md');
		expect(sources.map((s) => s.href)).toContain('https://github.com/michaelshimeles/bible/blob/main/LICENSES/README.md');
		const main = body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1];
		const external = hrefs(main).filter((h) => /^https?:/.test(h));
		for (const href of external) expect(sources.map((s) => s.href), href).toContain(href);
		// The FAQ links the source of each quote and claim, and the site's own pages.
		expect(hrefs(section(body, 'faq')!)).toEqual([
			SOURCES.bibles.href,
			SOURCES.licences.href,
			SOURCES.wikipedia.href,
			SOURCES.bibles.href,
			SOURCES.bridwell.href,
			SOURCES.wikipedia.href,
			SOURCES.wikipedia.href,
			'/compare/asv-vs-kjv',
			'/read/kjv',
			'/read/web',
			'/download'
		]);
		expect(existsSync('src/routes/(site)/download/+page.svelte')).toBe(true);
		expect(existsSync('src/routes/compare/asv-vs-kjv/+page.svelte')).toBe(true);
	});

	it('in facts only: no rankings or judgements of either translation', () => {
		let words = text(body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1]);
		for (const name of [kjv.name, web.name]) words = words.replaceAll(name, '');
		expect(words).not.toMatch(
			/\b(best|better|most|popular|famous|beloved|trusted|accurate|accuracy|reliable|faithful|literal|literally|readable|easy|easier|simple|simplest|greatest|finest|oldest|original|manuscripts?)\b/i
		);
	});

	it("is in the sitemap of the site's own pages, with a route for every comparison page", () => {
		const pages = sitePages(c);
		expect(pages.filter((p) => p === PATH)).toHaveLength(1);
		expect(COMPARISONS.map((p) => p.path)).toEqual(['/compare/kjv-vs-bsb', '/compare/asv-vs-kjv', PATH]);
		for (const p of COMPARISONS) expect(existsSync(`src/routes${p.path}/+page.svelte`), p.path).toBe(true);
		for (const p of COMPARISONS) expect(pages, p.path).toContain(p.path);
	});
});
