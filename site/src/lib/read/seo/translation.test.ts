/**
 * A translation's page (/read/kjv) as the server renders it: its title, its description and its
 * "About this translation" section, which must say only what the repository says.
 */
import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { load } from '../../../routes/read/[translation]/+page';
import Page from '../../../routes/read/[translation]/+page@.svelte';
import { core, type TranslationInfo } from '../core';
import { pageLanguage } from './meta';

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

let infos: TranslationInfo[];
/** The English translations: a Spanish one's title and description are in Spanish (spanish.test.ts). */
let english: TranslationInfo[];

beforeAll(async () => {
	const c = await core();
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

	it('still links every book of the translation and the other six translations', async () => {
		for (const info of infos) {
			const data = await pageData(info.id);
			const { body } = render(Page, { props: { data } as never });
			const hrefs = new Set([...body.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => m[1]));
			for (const other of infos.filter((t) => t !== info)) expect(hrefs).toContain(`/read/${other.id}`);
			expect([...hrefs].filter((h) => new RegExp(`^/read/${info.id}/[^/]+$`).test(h))).toHaveLength(66);
		}
	});
});
