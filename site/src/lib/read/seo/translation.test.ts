/**
 * A translation's page (/read/kjv) as the server renders it: its title, its description, its
 * "About this translation" section and the comparison at its end, which must say only what the
 * repository says.
 */
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/[translation]/+page';
import Page from '../../../routes/read/[translation]/+page@.svelte';
import { chapterLabel, core, type Core, type TranslationInfo } from '../core';
import { byEditionYear } from './compare';
import { pageLanguage, runsText } from './meta';
import { verseHref } from './pages';

type Data = Exclude<Awaited<ReturnType<typeof load>>, void>;
const pageData = (translation: string) =>
	load({ params: { translation } } as unknown as Parameters<typeof load>[0]) as Promise<Data>;

/** What the site offers, on the page and at the end of every translation's description. */
const OFFER = 'Read all 66 books free online, chapter by chapter.';

const decode = (s: string) =>
	s.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e as string]!);
const text = (html: string) => decode(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));

/** LICENSES/README.md's row for each bundled translation: where the section's facts come from. */
const licenseRows = new Map(
	readFileSync(new URL('../../../../../LICENSES/README.md', import.meta.url), 'utf8')
		.split('\n')
		.flatMap((line) => {
			const m = /^\| `([a-z0-9]+)` \|/.exec(line);
			return m ? [[m[1], line] as const] : [];
		})
);

let c: Core;
let infos: TranslationInfo[];
/** The English translations: a Spanish one's title and description are in Spanish (spanish.test.ts). */
let english: TranslationInfo[];

beforeAll(async () => {
	c = await core();
	infos = await Promise.all(c.bundled.map((id) => c.load(id)));
	expect(infos).toHaveLength(9);
	english = infos.filter((info) => pageLanguage(info) === 'en');
	expect(english).toHaveLength(7);
}, 60_000);

describe("a translation's page", () => {
	it('names the translation and says it can be read online free', async () => {
		for (const info of infos) {
			const { meta } = await pageData(info.id);
			const offer = pageLanguage(info) === 'es' ? 'Leer la Biblia en línea gratis' : 'Read Online Free';
			expect(meta.title).toBe(`${info.name} (${info.abbrev}) – ${offer} | Simply My Bible`);
		}
	});

	it('starts its description with what the translation is, uncut', async () => {
		for (const info of english) {
			const { meta, about } = await pageData(info.id);
			// A name that reads without "The": "Young's…".
			const subject = info.id === 'ylt' ? info.name : `The ${info.name}`;
			const [lead, rest] = meta.description.split(` ${OFFER}`);
			expect(lead, info.id).toMatch(new RegExp(`^${subject} \\(${info.abbrev}\\)(, [^,]+,)? is `));
			expect(about[0].startsWith(lead), info.id).toBe(true);
			expect(rest, info.id).toBe('');
			expect(meta.description.length, info.id).toBeLessThanOrEqual(155);
			expect(meta.description.endsWith('…'), info.id).toBe(false);
		}
	});

	it('says what the translation is in 60 to 120 words, from the licence notes only', async () => {
		for (const info of infos) {
			const { about } = await pageData(info.id);
			const words = about.join(' ');
			const count = words.split(/\s+/).length;
			expect(count, info.id).toBeGreaterThanOrEqual(60);
			expect(count, info.id).toBeLessThanOrEqual(120);
			// The edition's year, and no year LICENSES/README.md doesn't give for it.
			expect(words, info.id).toContain(String(info.year));
			for (const year of words.match(/\b(?:1[5-9]|20)\d\d\b/g) ?? []) expect(licenseRows.get(info.id), year).toContain(year);
			expect(words).toContain(info.name);
			expect(words).toMatch(/public domain/);
			// Facts, not opinions: no rankings and no judgements of the translation.
			expect(words.replaceAll(info.name, ''), info.id).not.toMatch(
				/\b(best|better|most|popular|famous|beloved|trusted|accurate|accuracy|reliable|faithful|literal|literally|readable|easy|greatest|finest|oldest)\b/i
			);
		}
	});

	it('shows the section above the books, with the same words as its description', async () => {
		for (const info of infos) {
			const data = await pageData(info.id);
			const { head, body } = render(Page, { props: { data } as never });
			expect(decode(head.match(/<meta name="description" content="([^"]*)"/)![1])).toBe(data.meta.description);
			const json = JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
			const page = json['@graph'].find((n: { '@type': string }) => n['@type'] === 'WebPage');
			expect(page.description).toBe(data.meta.description);
			expect(page.name).toBe(data.meta.title);

			const section = body.match(/<section[^>]*aria-labelledby="about"[^>]*>([\s\S]*?)<\/section>/)?.[1];
			expect(section, info.id).toBeDefined();
			const shown = text(section!);
			expect(shown).toContain('About this translation');
			// A Spanish translation's description is in Spanish, and the section in English.
			if (english.includes(info))
				for (const part of data.meta.description.split(` ${OFFER}`)) expect(shown, info.id).toContain(part);
			expect(shown).toContain(OFFER);
			for (const p of data.about) expect(shown).toContain(p);
			expect(body.indexOf('aria-labelledby="about"')).toBeLessThan(body.indexOf('aria-label="Old Testament"'));
		}
	});

	it('still links every book of the translation and every other translation', async () => {
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const hrefs = new Set([...body.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]));
			for (const other of infos.filter((t) => t !== info)) expect(hrefs).toContain(`/read/${other.id}`);
			expect([...hrefs].filter((h) => new RegExp(`^/read/${info.id}/[^/]+$`).test(h))).toHaveLength(66);
		}
	});
});

/** A section of a rendered page, by the id of its heading. */
const section = (body: string, id: string) =>
	body.match(new RegExp(`<section[^>]*aria-labelledby="${id}"[^>]*>([\\s\\S]*?)</section>`))?.[1];

/** A table's rows below its head, each as its cells' text and the link in its first cell. */
const rows = (html: string) =>
	[...html.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/)![1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) => ({
		cells: [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((m) => text(m[1]).trim()),
		href: row.match(/<a\b[^>]*\shref="([^"]*)"/)?.[1]
	}));

/** The words of the section's labels, in each language of the site's pages. */
const LABELS = {
	en: {
		heading: (abbrev: string) => `Compare ${abbrev} with other translations`,
		caption: 'Bible translations on this site in order of edition year, oldest first',
		columns: ['Translation', 'Language', 'Edition', 'Licence', 'Words of Christ in red'],
		yes: 'Yes',
		no: 'No',
		languages: { en: 'English', es: 'Spanish' } as Record<string, string>,
		sample: (abbrevs: string[]) => `John 3:16 in ${abbrevs.slice(0, -1).join(', ')} and ${abbrevs.at(-1)}`
	},
	es: {
		heading: (abbrev: string) => `Compara la ${abbrev} con otras traducciones`,
		caption: 'Traducciones de la Biblia en este sitio por año de edición, de la más antigua a la más reciente',
		columns: ['Traducción', 'Idioma', 'Edición', 'Licencia', 'Palabras de Cristo en rojo'],
		yes: 'Sí',
		no: 'No',
		languages: { en: 'Inglés', es: 'Español' } as Record<string, string>,
		sample: (abbrevs: string[]) => `Juan 3:16 en ${abbrevs.slice(0, -1).join(', ')} y ${abbrevs.at(-1)}`
	}
};

/** Each licence the core gives a bundled translation, in Spanish. */
const LICENCES_ES: Record<string, string> = {
	'Public Domain': 'Dominio público',
	'Public Domain (outside the United Kingdom)': 'Dominio público (fuera del Reino Unido)',
	'Public Domain (dedicated April 30, 2023)': 'Dominio público (desde el 30 de abril de 2023)'
};

/** John 3, where the sample verse is. */
/** The comparison pages (comparisons.ts) and the links to them from their translations' pages. */
const VERSUS = [
	{ path: '/compare/kjv-vs-bsb', pair: ['kjv', 'bsb'], short: 'KJV vs BSB', long: 'Compare KJV and BSB side by side' },
	{ path: '/compare/asv-vs-kjv', pair: ['asv', 'kjv'], short: 'ASV vs KJV', long: 'Compare ASV and KJV side by side' },
	{ path: '/compare/kjv-vs-web', pair: ['kjv', 'web'], short: 'KJV vs WEB', long: 'Compare KJV and WEB side by side' }
];
const JOHN_3 = () => c.books.find((b) => b.name === 'John')!.firstChapter + 2;

describe("a translation's page compares it with the others", () => {
	it('at the end of the page, under a heading in the language of the page', async () => {
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const words = LABELS[pageLanguage(info)];
			const shown = section(body, 'compare');
			expect(shown, info.id).toBeDefined();
			expect(text(shown!.match(/<h2[^>]*>([\s\S]*?)<\/h2>/)![1]).trim()).toBe(words.heading(info.abbrev));
			expect(text(shown!.match(/<caption[^>]*>([\s\S]*?)<\/caption>/)![1]).trim()).toBe(words.caption);
			expect([...shown!.matchAll(/<th scope="col"[^>]*>([^<]*)<\/th>/g)].map((m) => m[1])).toEqual(words.columns);
			// The "About this translation" section says the other translations are at the end.
			expect(body.indexOf('aria-labelledby="compare"')).toBeGreaterThan(body.indexOf('aria-label="New Testament"'));
			expect(data.about.join(' ')).toContain('other translations on Simply My Bible are at the end of this page');
			// A Spanish page's labels are all Spanish (the names and verses are as the translations give them).
			if (pageLanguage(info) === 'es') {
				let labels = text(shown!.replace(/<dd[\s\S]*?<\/dd>/g, ''));
				for (const t of infos) labels = labels.replaceAll(t.name, '');
				expect(labels, info.id).not.toMatch(/\b(Compare|Translation|Language|Edition|Licence|License|Public|Words|Yes|in red)\b/);
			}
		}
	});

	it('with a row for every translation on the site, each cell from what the core and LICENSES say of it', async () => {
		// The core marks the words of Christ only in the KJV's and the WEB's texts.
		expect(infos.filter((t) => t.redLetters).map((t) => t.id)).toEqual(['kjv', 'web']);
		// The core gives every bundled translation a year, all different, so the rows go by it alone.
		const years = infos.map((t) => t.year);
		expect(years.every((y) => typeof y === 'number' && y > 0)).toBe(true);
		expect(new Set(years).size).toBe(infos.length);
		const order = [...infos].sort((a, b) => a.year! - b.year!);
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const language = pageLanguage(info);
			const words = LABELS[language];
			const table = rows(section(body, 'compare')!);
			expect(table, info.id).toHaveLength(infos.length);
			table.forEach((row, i) => {
				const t = order[i];
				const licence = language === 'es' ? LICENCES_ES[t.license] : t.license;
				expect(licence, t.license).toBeDefined();
				// A translation's page links the other's row to the page that compares the two.
				const versus = VERSUS.find((p) => t !== info && p.pair.includes(info.id) && p.pair.includes(t.id));
				expect(row.cells, `${info.id}: ${t.id}`).toEqual([
					`${t.abbrev} ${t.name}${versus ? ` ${versus.short}` : ''}`,
					words.languages[t.language],
					String(t.year),
					licence,
					t.redLetters ? words.yes : words.no
				]);
				// Its own row is no link; every other one links to its translation's page.
				expect(row.href, `${info.id}: ${t.id}`).toBe(t === info ? undefined : `/read/${t.id}`);
				// The year and the licence are LICENSES/README.md's.
				expect(licenseRows.get(t.id), t.id).toContain(String(t.year));
				expect(licenseRows.get(t.id), t.id).toContain('| Public domain |');
				expect(t.license, t.id).toMatch(/^Public Domain\b/);
			});
		}
	});

	it('in order of edition year, oldest first, ties and translations without a year in their order', () => {
		expect(byEditionYear(infos).map((t) => t.id)).toEqual(['kjv', 'wbs', 'dby', 'ylt', 'asv', 'rv1909', 'web', 'bsb', 'bes']);
		const list = [
			{ id: 'a', year: 2000 },
			{ id: 'b', year: null },
			{ id: 'c', year: 1900 },
			{ id: 'd', year: 2000 },
			{ id: 'e', year: null },
			{ id: 'f', year: 1611 },
			{ id: 'g', year: 1900 }
		];
		const sorted = byEditionYear(list);
		expect(sorted.map((t) => t.id)).toEqual(['f', 'c', 'g', 'a', 'd', 'b', 'e']);
		// Years never go down, and those without one are last.
		const known = sorted.filter((t) => t.year !== null).map((t) => t.year!);
		expect(known).toEqual([...known].sort((a, b) => a - b));
		expect(sorted.slice(known.length).every((t) => t.year === null)).toBe(true);
		// The list it was given stays as it was.
		expect(list.map((t) => t.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
	});

	it('and shows John 3:16 in it and three others, those in its own language first, each linked to the verse', async () => {
		const expected: Record<string, string[]> = {
			kjv: ['kjv', 'web', 'bsb', 'asv'],
			web: ['web', 'kjv', 'bsb', 'asv'],
			bsb: ['bsb', 'kjv', 'web', 'asv'],
			asv: ['asv', 'kjv', 'web', 'bsb'],
			ylt: ['ylt', 'kjv', 'web', 'bsb'],
			dby: ['dby', 'kjv', 'web', 'bsb'],
			wbs: ['wbs', 'kjv', 'web', 'bsb'],
			rv1909: ['rv1909', 'bes', 'kjv', 'web'],
			bes: ['bes', 'rv1909', 'kjv', 'web']
		};
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const words = LABELS[pageLanguage(info)];
			const shown = section(body, 'compare')!;
			const ids = expected[info.id];
			const abbrevs = ids.map((id) => c.info(id)!.abbrev);
			expect(text(shown.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? '').trim(), info.id).toBe(words.sample(abbrevs));
			const verses = [...shown.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd lang="([^"]*)"[^>]*>([\s\S]*?)<\/dd>/g)].map(
				([, dt, lang, dd]) => ({
					href: dt.match(/<a\b[^>]*\shref="([^"]*)"/)?.[1],
					label: text(dt).trim(),
					lang,
					text: text(dd).trim()
				})
			);
			expect(verses, info.id).toEqual(
				ids.map((id) => {
					const t = c.info(id)!;
					const verse = c.verse(id, { book: 42, chapter: 3, verse: 16 })!;
					return {
						href: verseHref(c.books, id, JOHN_3(), 16),
						// The verse as its translation names it: "Juan 3:16" in a Spanish one.
						label: `${c.chapterLabel(id, JOHN_3())}:16 (${t.abbrev})`,
						lang: t.language,
						text: runsText(verse.runs)
					};
				})
			);
			// The core's text, from translations in the public domain (LICENSES/README.md).
			for (const id of ids) expect(licenseRows.get(id), id).toContain('| Public domain |');
		}
		expect(chapterLabel(JOHN_3())).toBe('John 3');
	});

	it('and links each pair to the page that sets them side by side, from both pages only', async () => {
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const shown = section(body, 'compare')!;
			for (const p of VERSUS) {
				const links = [...shown.matchAll(new RegExp(`<a\\b[^>]*\\shref="${p.path}"[^>]*>([\\s\\S]*?)</a>`, 'g'))].map((m) => text(m[1]).trim());
				if (!p.pair.includes(info.id)) {
					expect(links, `${info.id} ${p.path}`).toEqual([]);
					continue;
				}
				// From the other one's row, and under the table, before John 3:16.
				expect(links, `${info.id} ${p.path}`).toEqual([p.short, p.long]);
				const other = p.pair.find((id) => id !== info.id)!;
				const row = [...shown.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].find((m) => m[1].includes(`href="/read/${other}"`))![1];
				expect(row).toContain(`href="${p.path}"`);
				const below = shown.indexOf(p.long);
				expect(below).toBeGreaterThan(shown.indexOf('</table>'));
				expect(below).toBeLessThan(shown.indexOf('<h3'));
			}
			// The KJV's page has all three, the BSB's first, as it had before the ASV's, and the WEB's last.
			if (info.id === 'kjv') {
				expect(shown.indexOf(VERSUS[0].long)).toBeGreaterThan(0);
				expect(shown.indexOf(VERSUS[0].long)).toBeLessThan(shown.indexOf(VERSUS[1].long));
				expect(shown.indexOf(VERSUS[1].long)).toBeLessThan(shown.indexOf(VERSUS[2].long));
			}
		}
	});

	it('in facts only: no rankings, no judgements, no new structured data', async () => {
		const names = infos.map((t) => t.name);
		for (const info of infos) {
			const data = await pageData(info.id);
			const { head, body } = render(Page, { props: { data } as never });
			const table = section(body, 'compare')!.replace(/<dl[\s\S]*<\/dl>/, '');
			let shown = text(table);
			for (const name of names) shown = shown.replaceAll(name, '');
			expect(shown, info.id).not.toMatch(
				// "Oldest first" in the caption is the order of the rows, not a claim about one translation.
				/\b(best|better|most|popular|famous|beloved|trusted|accurate|accuracy|reliable|faithful|literal|literally|readable|easy|simple|simplest|modern|greatest|finest|oldest(?! first\b))\b/i
			);
			expect(head, info.id).not.toContain('FAQPage');
			const graph = JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1])['@graph'];
			expect(graph.map((n: { '@type': string }) => n['@type']).sort(), info.id).toEqual(['BreadcrumbList', 'WebPage', 'WebSite']);
		}
	});
});
