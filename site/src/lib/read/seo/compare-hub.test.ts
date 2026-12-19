/**
 * /compare as the server renders it: its <head>, the answer, a link to every comparison page, the
 * table and the verses from the core, questions and answers that match the FAQPage word for word,
 * the sources, the sitemap entry and the link from /read. Every fact the repository holds is
 * checked against it, and each verse is in all seven English translations.
 */
import { existsSync, readFileSync } from 'node:fs';
import type { RequestEvent } from '@sveltejs/kit';
import type { ResolveOptions } from '@sveltejs/kit/hooks';
import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { handle } from '../../../hooks.server';
import { load } from '../../../routes/compare/+page.server';
import Page from '../../../routes/compare/+page.svelte';
import { load as readLoad } from '../../../routes/read/+layout.server';
import ReadLayout from '../../../routes/read/+layout.svelte';
import { translationPath, versePath } from '../books';
import { core, type Core, type TranslationInfo } from '../core';
import { compareLink } from './browse';
import { HUB_VERSES, SOURCES } from './compare-hub';
import { asvVsKjv } from './asv-vs-kjv';
import { plainText } from './comparison-page';
import { COMPARE_PATH, COMPARISONS } from './comparisons';
import { kjvVsBsb } from './kjv-vs-bsb';
import { kjvVsWeb } from './kjv-vs-web';
import { runsText } from './meta';
import { hasVersePages, verseHref } from './pages';
import { sitemaps, sitePages } from './sitemap';

// hooks.server.ts hands the core the server's copies of its files, which only a running server
// can read; the tests read them from disk, as prerendering does.
vi.mock('../bundled', () => import('../node'));

const PATH = '/compare';
const URL_ = `https://simplymybible.com${PATH}`;
const ENGLISH = ['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs'];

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
const BIBLES_RAW = readFileSync('../LICENSES/bibles.md', 'utf8');
const BIBLES = BIBLES_RAW.replace(/\s+/g, ' ');

let c: Core;
let english: TranslationInfo[];
let data: Data;
let head: string;
let body: string;

beforeAll(async () => {
	c = await core();
	english = await Promise.all(ENGLISH.map((id) => c.load(id)));
	data = (await load({} as never)) as Data;
	const html = render(Page, { props: { data } as never });
	head = html.head;
	body = html.body;
}, 60_000);

describe('/compare', () => {
	it('has a title, a description and a canonical address of its own', () => {
		const title = decode(head.match(/<title>([^<]*)<\/title>/)![1]);
		expect(title).toBe('Compare Bible Translations Side by Side | Simply My Bible');
		expect(title.length).toBeLessThanOrEqual(60);
		const description = meta(head, 'name', 'description');
		expect(description).toBe(data.meta.description);
		expect(description).toBe(
			"Compare 7 public-domain English Bible translations side by side: KJV, WEB, BSB, ASV, YLT, DBY and WBS, with each one's edition, licence and sample verses."
		);
		expect(description.length).toBeLessThanOrEqual(155);
		expect(head).toContain(`<link rel="canonical" href="${URL_}"`);
		expect(meta(head, 'property', 'og:url')).toBe(URL_);
		expect(meta(head, 'property', 'og:type')).toBe('article');
		expect(meta(head, 'property', 'og:title')).toBe(title);
		expect(meta(head, 'property', 'og:description')).toBe(description);
		expect(meta(head, 'property', 'og:image')).toBe('https://simplymybible.com/og.jpg');
		expect(head).not.toContain('noindex');
		const page = graph(head).find((n) => n['@type'] === 'WebPage')!;
		expect(page).toMatchObject({ '@id': URL_, url: URL_, name: title, description, inLanguage: 'en' });
		const crumbs = graph(head).find((n) => n['@type'] === 'BreadcrumbList')!.itemListElement as { name: string; item: string }[];
		expect(crumbs.map((c) => [c.name, c.item])).toEqual([
			['Home', 'https://simplymybible.com/'],
			['Compare translations', URL_]
		]);
		// The breadcrumbs on the page are the same trail.
		const nav = body.match(/<nav aria-label="Breadcrumb">([\s\S]*?)<\/nav>/)![1];
		expect(hrefs(nav)).toEqual(['/']);
		expect(text(nav)).toBe('Home Compare translations');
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

	it('opens with its heading and a short answer naming the seven English translations', () => {
		expect(text(body.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1])).toBe('Compare Bible Translations Side by Side');
		const answer = inline(body.match(/<p class="answer[^"]*">([\s\S]*?)<\/p>/)![1]);
		expect(answer).toBe(plainText(data.answer));
		expect(answer.split(/(?<=\.) /)).toHaveLength(3);
		expect(answer).toBe(
			"Simply My Bible has 7 English Bible translations built in, free to read and compare online: King James Version (KJV), World English Bible (WEB), Berean Standard Bible (BSB), American Standard Version (ASV), Young's Literal Translation (YLT), Darby Translation (DBY) and Webster Bible (WBS). " +
				'All 7 are in the public domain (the KJV outside the United Kingdom), and the editions here run from 1769 to 2023. ' +
				'Open a side-by-side comparison below, or see all 7 in one table and 3 verses in each.'
		);
		// The English ones are every bundled translation but the Spanish two.
		expect(c.bundled.filter((id) => !ENGLISH.includes(id))).toEqual(['rv1909', 'bes']);
		for (const t of english) expect(t.language, t.id).toBe('en');
		expect(body.indexOf('class="answer')).toBeLessThan(body.indexOf('aria-labelledby="pages"'));
	});

	it('links to every comparison page, with what each one holds', async () => {
		const shown = section(body, 'pages')!;
		const items = [...shown.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => ({
			href: hrefs(li),
			title: text(li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)![1]),
			words: text(li.replace(/<h3[\s\S]*?<\/h3>/, ''))
		}));
		expect(items.map((i) => i.href)).toEqual(COMPARISONS.map((p) => [p.path]));
		expect(items.map((i) => i.title)).toEqual(['KJV vs BSB', 'ASV vs KJV', 'KJV vs WEB']);
		for (const p of COMPARISONS) expect(existsSync(`src/routes${p.path}/+page.svelte`), p.path).toBe(true);
		// Each summary's count of verses is the page's own.
		const pages = [await kjvVsBsb(c), await asvVsKjv(c), await kjvVsWeb(c)];
		expect(pages.map((p) => p.meta.path)).toEqual(COMPARISONS.map((p) => p.path));
		items.forEach((item, i) => {
			const [a, b] = COMPARISONS[i].pair.map((id) => english.find((t) => t.id === id)!);
			expect(item.words).toBe(
				`${a.name} and ${b.name} The ${a.abbrev}'s ${a.year} edition and the ${b.abbrev}'s ${b.year} edition: ${pages[i].verses.length} verses side by side, a table of each one's edition and licence, and questions answered with sources.`
			);
		});
		expect(items[0].words).toContain("The KJV's 1769 edition and the BSB's 2023 edition: 10 verses side by side");
	});

	it('has a table of the seven by edition year, from the core and LICENSES/README.md', () => {
		const table = section(body, 'table')!;
		expect(text(table.match(/<caption[^>]*>([\s\S]*?)<\/caption>/)![1])).toBe(
			'English Bible translations on Simply My Bible in order of edition year, earliest first'
		);
		const rows = [...table.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)![1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, r]) => ({
			href: hrefs(r),
			cells: [...r.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => text(m[1]))
		}));
		expect(rows.map((r) => r.cells)).toEqual([
			['King James Version', 'KJV', '1769', 'Public Domain (outside the United Kingdom)', 'Yes'],
			['Webster Bible', 'WBS', '1833', 'Public Domain', 'No'],
			['Darby Translation', 'DBY', '1890', 'Public Domain', 'No'],
			["Young's Literal Translation", 'YLT', '1898', 'Public Domain', 'No'],
			['American Standard Version', 'ASV', '1901', 'Public Domain', 'No'],
			['World English Bible', 'WEB', '2020', 'Public Domain', 'Yes'],
			['Berean Standard Bible', 'BSB', '2023', 'Public Domain (dedicated April 30, 2023)', 'No']
		]);
		expect(rows.map((r) => r.href)).toEqual(
			['kjv', 'wbs', 'dby', 'ylt', 'asv', 'web', 'bsb'].map((id) => [translationPath(id)])
		);
		for (const t of english) {
			const row = rows.find((r) => r.cells[1] === t.abbrev)!;
			// Each is the core's word, and LICENSES/README.md has the same year and status.
			expect(row.cells, t.id).toEqual([t.name, t.abbrev, String(t.year), t.license, t.redLetters ? 'Yes' : 'No']);
			expect(licenseRows.get(t.id), t.id).toContain(String(t.year));
			expect(licenseRows.get(t.id), t.id).toContain('| Public domain |');
		}
	});

	it("sets 3 verses out in all seven, their text the core's, each linked to its verse or chapter", () => {
		const shown = section(body, 'verses')!;
		expect(text(shown.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)![1])).toBe('3 verses in all 7');
		const items = [...shown.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(([, li]) => ({
			label: text(li.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)![1]),
			texts: [...li.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(([, dt, dd]) => ({
				abbrev: text(dt),
				href: hrefs(dt)[0],
				text: inline(dd)
			}))
		}));
		expect(items.map((i) => i.label)).toEqual(['Genesis 1:1', 'Psalm 23:1', 'John 3:16']);
		const order = ['kjv', 'wbs', 'dby', 'ylt', 'asv', 'web', 'bsb'].map((id) => english.find((t) => t.id === id)!);
		items.forEach((item, i) => {
			const ref = HUB_VERSES[i];
			const index = c.books[ref.book].firstChapter + ref.chapter - 1;
			expect(item.texts, item.label).toEqual(
				order.map((t) => ({
					abbrev: t.abbrev,
					href: verseHref(c.books, t.id, index, ref.verse),
					text: runsText(c.verse(t.id, ref)!.runs)
				}))
			);
			for (const t of order) {
				// In all seven, and the verse each numbers as its own, not one joined to the next.
				const v = c.verse(t.id, ref);
				expect(v, `${t.id} ${item.label}`).toBeTruthy();
				expect([v!.number, v!.numberEnd], `${t.id} ${item.label}`).toEqual([ref.verse, ref.verse]);
				expect(runsText(v!.runs).length, `${t.id} ${item.label}`).toBeGreaterThan(20);
			}
		});
		// The KJV, BSB and WEB link to the verse's own page, the others to the verse in its chapter.
		const john = items.find((i) => i.label === 'John 3:16')!.texts.map((t) => t.href);
		expect(john).toEqual([
			'/read/kjv/john/3/16',
			'/read/wbs/john/3#v16',
			'/read/dby/john/3#v16',
			'/read/ylt/john/3#v16',
			'/read/asv/john/3#v16',
			'/read/web/john/3/16',
			'/read/bsb/john/3/16'
		]);
		for (const t of order.filter((t) => hasVersePages(c.bundled, t.id))) {
			expect(john[order.indexOf(t)]).toBe(versePath(c.books, t.id, c.books[42].firstChapter + 2, 16));
		}
		// No verse is typed into the code: the words come from the core when the page is built.
		const source = ['src/lib/read/seo/compare-hub.ts', 'src/routes/compare/+page.svelte', 'src/routes/compare/+page.server.ts']
			.map((f) => readFileSync(f, 'utf8'))
			.join('');
		for (const item of items) for (const t of item.texts) expect(source).not.toContain(t.text.slice(0, 30));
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
			'Which Bible translations can I compare on Simply My Bible?',
			'Are these translations in the public domain?',
			'Which translation here has the earliest edition, and which the latest?',
			'How do the KJV, ASV, WEB and BSB differ?',
			'Can I read two translations side by side in the reader?'
		]);
		// The other translations are named by their language, from the core.
		expect(listed[0].answer).toContain('The site has 2 Spanish translations too: Reina-Valera 1909 and La Biblia en Español Sencillo.');
		expect(listed[2].answer).toContain(
			'By edition year, the earliest is the King James Version (1769) and the latest is the Berean Standard Bible (2023).'
		);
		expect(listed[3].answer).toContain(
			'On this site, the KJV is the 1769 edition, the ASV is the 1901 edition, the WEB is the 2020 edition and the BSB is the 2023 edition. Of these, the KJV and the WEB mark the words of Christ in red; the ASV and the BSB don\'t.'
		);
	});

	it('takes every claim in its answers from the repository', () => {
		const answers = section(body, 'faq')!;
		const answerTo = (q: string) => inline(answers.match(new RegExp(`${q}</h3>\\s*<p[^>]*>([\\s\\S]*?)</p>`))![1]);
		// Each English translation's eBible.org statement, copied in LICENSES/bibles.md, says "Public Domain".
		for (const abbrev of ['KJV', 'WEB', 'BSB', 'ASV', 'YLT', 'DBY', 'WBS']) {
			const statement = BIBLES_RAW.split(/^## /m).find((s) => s.startsWith(`${abbrev} — `))!;
			expect(statement, abbrev).toContain('Public Domain');
		}
		const pd = answerTo('Are these translations in the public domain\\?');
		expect(BIBLES).toContain(pd.match(/"([^"]+\.)"/)![1]);
		expect(licenseRows.get('kjv')).toContain('Crown letters patent');
		// The years a translation first appeared in, as LICENSES/README.md gives them.
		const editions = answerTo('Which translation here has the earliest edition, and which the latest\\?');
		expect(editions).toContain("gives 1862 and 1898 for Young's Literal Translation, and 1867 and 1890 for the Darby Translation.");
		expect(licenseRows.get('ylt')).toContain('published 1862/1898');
		expect(licenseRows.get('dby')).toContain('published 1867/1890');
		// The reader's translation menu has the Parallel view the last answer names.
		expect(readFileSync('src/lib/read/chrome/TranslationMenu.svelte', 'utf8')).toContain('<MenuHeader label="Parallel view" />');
		expect(answerTo('Can I read two translations side by side in the reader\\?')).toContain('under Parallel view');
	});

	it('links each source it cites, and no other site', () => {
		const sources = Object.values(SOURCES);
		expect(hrefs(section(body, 'sources')!)).toEqual(sources.map((s) => s.href));
		expect(sources.map((s) => s.href)).toEqual([
			'https://github.com/michaelshimeles/bible/blob/main/LICENSES/README.md',
			'https://github.com/michaelshimeles/bible/blob/main/LICENSES/bibles.md',
			'https://ebible.org/'
		]);
		// Every translation's text is from eBible.org (LICENSES/README.md).
		for (const t of english) expect(licenseRows.get(t.id), t.id).toMatch(/\| `eng[A-Za-z0-9-]+` \|/);
		const main = body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1];
		const external = hrefs(main).filter((h) => /^https?:/.test(h));
		for (const href of external) expect(sources.map((s) => s.href), href).toContain(href);
		const faqLinks = hrefs(section(body, 'faq')!);
		for (const id of c.bundled) expect(faqLinks, id).toContain(translationPath(id));
		for (const p of COMPARISONS) expect(faqLinks, p.path).toContain(p.path);
		for (const path of ['/read', '/download']) expect(faqLinks).toContain(path);
		expect(existsSync('src/routes/(site)/download/+page.svelte')).toBe(true);
	});

	it('in facts only: no rankings or judgements of any translation', () => {
		let words = text(body.match(/<main[^>]*>([\s\S]*?)<\/main>/)![1]);
		for (const t of english) words = words.replaceAll(t.name, '');
		expect(words).not.toMatch(
			/\b(best|better|most|popular|famous|beloved|trusted|accurate|accuracy|reliable|faithful|literal|literally|readable|easy|easier|simple|simplest|greatest|finest|original|manuscripts?)\b/i
		);
	});

	it("is in the sitemap of the site's own pages", async () => {
		expect(COMPARE_PATH).toBe(PATH);
		const pages = sitePages(c);
		expect(pages.filter((p) => p === PATH)).toHaveLength(1);
		expect(pages.indexOf(PATH)).toBeLessThan(pages.indexOf(COMPARISONS[0].path));
		const file = (await sitemaps()).find((s) => s.file === 'pages.xml')!;
		expect(file.paths).toContain(PATH);
	});

	it('is linked from /read in plain HTML', { timeout: 60_000 }, async () => {
		expect(compareLink).toEqual({ href: PATH, name: 'Compare Bible translations side by side' });
		const readData = await readLoad({ params: {} } as unknown as Parameters<typeof readLoad>[0]);
		const nothing = createRawSnippet(() => ({ render: () => '<span></span>' }));
		const html = render(ReadLayout, { props: { data: readData, children: nothing } as never }).body;
		expect(html).toMatch(/<a href="\/compare"[^>]*>Compare Bible translations side by side<\/a>/);
	});
});
