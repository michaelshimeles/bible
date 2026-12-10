/**
 * The Spanish translations on the web: the reader's pages and the core name the books as the
 * translation does ("Juan 3"), typed references read the Spanish names, and the English texts
 * keep the English names. Addresses keep the English book names.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { load as bookPage } from '../../routes/read/[translation]/[book]/+page';
import { load as chapterPage } from '../../routes/read/+layout.server';
import { ReadApp } from './app.svelte';
import { core, type Core } from './core';
import type { Crumb } from './seo/meta';

/** A page's breadcrumb names. */
const names = (crumbs: Crumb[]) => crumbs.map((x) => x.name);

type Chapter = Exclude<Awaited<ReturnType<typeof chapterPage>>, void>;
type Book = Exclude<Awaited<ReturnType<typeof bookPage>>, void>;
const chapter = (params: Record<string, string>) =>
	chapterPage({ params } as unknown as Parameters<typeof chapterPage>[0]) as Promise<Chapter>;
const book = (params: Record<string, string>) =>
	bookPage({ params } as unknown as Parameters<typeof bookPage>[0]) as Promise<Book>;

const JOHN = 42;
const ACTS = 43;

let c: Core;

beforeAll(async () => {
	c = await core();
	await Promise.all(c.bundled.map((id) => c.load(id)));
}, 60_000);

describe('the Spanish translations', () => {
	it('are bundled after the English ones, in Spanish', () => {
		expect(c.bundled).toEqual(['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs', 'rv1909', 'bes']);
		for (const id of ['rv1909', 'bes']) expect(c.info(id)?.language).toBe('es');
		expect(c.info('kjv')?.language).toBe('en');
	});

	it('name the books in Spanish; English texts keep no names of their own', () => {
		const names = c.bookNames('rv1909')!;
		expect(names[0]).toEqual({ name: 'Génesis', abbrev: 'Gn' });
		expect(names[JOHN]).toEqual({ name: 'Juan', abbrev: 'Jn' });
		expect(names[ACTS]).toEqual({ name: 'Hechos', abbrev: 'Hch' });
		expect(c.bookNames('kjv')).toBeNull();
		expect(c.chapterLabel('rv1909', c.books[JOHN].firstChapter + 2)).toBe('Juan 3');
		expect(c.chapterLabel('kjv', c.books[JOHN].firstChapter + 2)).toBe('John 3');
	});

	it('read typed Spanish references and label them in Spanish', () => {
		expect(c.suggestReferences('rv1909', 'Juan 3:16', 1)[0]).toMatchObject({ book: JOHN, chapter: 3, verse: 16, label: 'Juan 3:16' });
		expect(c.suggestReferences('bes', 'hch 2', 1)[0]).toMatchObject({ book: ACTS, chapter: 2, label: 'Hechos 2' });
		expect(c.filterBooks('rv1909', 'hech')[0]).toBe(ACTS);
		// The English names still work in a Spanish text, and an English text reads as before.
		expect(c.suggestReferences('rv1909', 'john 3:16', 1)[0]).toMatchObject({ book: JOHN, label: 'Juan 3:16' });
		expect(c.suggestReferences('kjv', 'jn 3:16', 1)[0]).toMatchObject({ book: JOHN, label: 'John 3:16' });
	});

	it("give a chapter page the book's Spanish name, at the English address", async () => {
		const data = await chapter({ translation: 'rv1909', book: 'john', chapter: '3' });
		expect(data.label).toBe('Juan 3');
		expect(data.short).toBe('Jn 3');
		expect(data.path).toBe('/read/rv1909/john/3');
		// In Spanish for search engines (seo/spanish.test.ts).
		expect(data.title).toBe('Juan 3 – Reina-Valera 1909 (RV1909) | Simply My Bible');
		expect(data.description.startsWith('Juan 3 (RV1909): ')).toBe(true);
		expect(names(data.crumbs)).toEqual(['Inicio', 'RV1909', 'Juan', '3']);
		expect(data.crumbs[2].path).toBe('/read/rv1909/john');
		expect(data.content.bookName).toBe('Juan');
	});

	it('keep the English chapter pages as they were', async () => {
		const data = await chapter({ translation: 'kjv', book: 'john', chapter: '3' });
		expect(data.label).toBe('John 3');
		expect(data.short).toBe('John 3');
		expect(data.title).toBe('John 3 KJV – Read the Full Chapter | Simply My Bible');
		expect(names(data.crumbs)).toEqual(['Home', 'KJV', 'John', '3']);
	});

	it("give a book page the book's and its chapters' Spanish names", async () => {
		const data = await book({ translation: 'rv1909', book: 'acts' });
		expect(data.book.name).toBe('Hechos');
		expect(data.meta.title).toBe('Hechos – Reina-Valera 1909 (RV1909) | Simply My Bible');
		expect(data.meta.path).toBe('/read/rv1909/acts');
		expect(data.chapters[0]).toMatchObject({ label: 'Hechos 1', href: '/read/rv1909/acts/1' });
		expect(data.prev).toEqual({ name: 'Juan', href: '/read/rv1909/john' });
		expect(names(data.meta.crumbs)).toEqual(['Inicio', 'RV1909', 'Hechos']);

		const kjv = await book({ translation: 'kjv', book: 'acts' });
		expect(kjv.book.name).toBe('Acts');
		expect(kjv.chapters[0].label).toBe('Acts 1');
		expect(kjv.prev?.name).toBe('John');
	});

	it("name the reader's chapter in Spanish, and in English again for the NLT after one", () => {
		const john3 = c.books[JOHN].firstChapter + 2;
		const content = c.chapter('rv1909', john3, { versePerLine: false, headings: true, verseNumbers: true });
		const app = new ReadApp({
			translations: c.bundled.map((id) => c.info(id)!),
			sections: c.sections,
			translation: 'rv1909',
			chapter: john3,
			content,
			label: 'Juan 3',
			short: 'Jn 3'
		});
		app.core = c;
		app.loaded.add('rv1909');
		expect(app.chapterName(john3)).toBe('Juan 3');
		expect(app.chapterName(john3, true)).toBe('Jn 3');
		expect(app.bookName(ACTS)).toBe('Hechos');
		expect(app.suggestReferences('hch 2', 1)[0]?.label).toBe('Hechos 2');
		// The NLT is read live and is English; search and study text still come from the RV1909.
		app.settings.translation = 'nlt';
		expect(app.textTranslation()).toBe('rv1909');
		expect(app.chapterName(john3)).toBe('John 3');
		expect(app.chapterName(john3, true)).toBe('John 3');
		expect(app.bookName(ACTS)).toBe('Acts');
		expect(app.suggestReferences('john 3', 1)[0]?.label).toBe('John 3');
	});
});
