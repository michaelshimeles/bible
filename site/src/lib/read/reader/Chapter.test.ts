// @vitest-environment happy-dom
import { mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { BOOKS, bookFromSlug, chapterFromPath } from '../books';
import type { ChapterContent } from '../core';
import Chapter from './Chapter.svelte';

/** A typeset chapter with no verses (the heads are what's tested). */
function content(slug: string, n: number): ChapterContent {
	const book = bookFromSlug(BOOKS, slug)!;
	return {
		index: chapterFromPath(BOOKS, slug, String(n))!,
		book: book.index,
		chapter: n,
		status: { type: 'ready' },
		bookName: book.name,
		bookTitle: book.name === 'James' ? 'The General Epistle of James' : '',
		blocks: []
	};
}

/** A bundled translation: named in full, with a page of its own. */
const KJV = { abbrev: 'KJV', translationName: 'King James Version', translationHref: '/read/kjv' };

let mounted: ReturnType<typeof mount>[] = [];

afterEach(() => {
	for (const m of mounted) unmount(m);
	mounted = [];
	document.body.replaceChildren();
});

const text = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

/** Chapters one after another, as the reader's scroller holds them; `here` is the one in the address. */
function reader(
	chapters: (ChapterContent | string)[],
	here = 0,
	quiet = false,
	translation: { abbrev: string; translationName?: string; translationHref?: string } = KJV
) {
	chapters.forEach((c, i) => {
		const loading = typeof c === 'string';
		mounted.push(
			mount(Chapter, {
				target: document.body,
				props: {
					index: loading ? 0 : c.index,
					content: loading ? null : c,
					label: loading ? c : '',
					...translation,
					marks: new Map(),
					selected: new Set<number>(),
					flash: null,
					noteOpen: null,
					quiet,
					redLetters: false,
					justify: false,
					anchors: i === here
				}
			})
		);
	});
	return {
		h1: [...document.querySelectorAll('h1')].map(text),
		h2: [...document.querySelectorAll('h2')].map(text),
		/** The line under each head. */
		version: [...document.querySelectorAll('.head .version')].map(text)
	};
}

describe('chapter heads', () => {
	it('name a later chapter by its book and number', () => {
		expect(reader([content('james', 2)]).h1).toEqual(['James 2']);
	});

	it('name a psalm as the site does ("Psalm 5")', () => {
		expect(reader([content('psalms', 5)]).h1).toEqual(['Psalm 5']);
	});

	it('name a first chapter by its number too, not just its book', () => {
		expect(reader([content('james', 1)]).h1).toEqual(['James 1']);
		expect(document.querySelector('.subtitle')?.textContent).toBe('The General Epistle of James');
	});

	it('give the page one h1, the chapter in the address; the chapters around it are h2s', () => {
		const { h1, h2 } = reader([content('james', 1), content('james', 2), content('james', 3)], 1);
		expect(h1).toEqual(['James 2']);
		expect(h2).toEqual(['James 1', 'James 3']);
	});

	it('keep a heading in focus mode', () => {
		expect(reader([content('romans', 10)], 0, true).h1).toEqual(['Romans 10 · KJV']);
	});

	it('keep a psalm heading in focus mode', () => {
		expect(reader([content('psalms', 5)], 0, true).h1).toEqual(['Psalm 5 · KJV']);
	});

	it('name a chapter still loading from its label', () => {
		expect(reader(['Romans 10']).h1).toEqual(['Romans 10']);
	});
});

describe("the translation under a chapter's head", () => {
	it('is named in full with its abbreviation, as a verse page names it, and links to its page', () => {
		const { version } = reader([content('1-john', 4)]);
		expect(version).toEqual(['King James Version (KJV)']);
		const link = document.querySelector<HTMLAnchorElement>('.head .version a')!;
		expect(link.getAttribute('href')).toBe('/read/kjv');
		expect(text(link)).toBe('King James Version (KJV)');
	});

	it('follows the h1 directly, and the h1 still names just the chapter', () => {
		const { h1 } = reader([content('1-john', 4)]);
		expect(h1).toEqual(['1 John 4']);
		expect(document.querySelector('h1')!.nextElementSibling!.matches('p.version')).toBe(true);
	});

	it('is under every kind of head, the chapters around the one in the address too', () => {
		const { version } = reader([content('james', 1), content('james', 2), content('psalms', 5)], 1);
		expect(version).toEqual(Array(3).fill('King James Version (KJV)'));
		// A first chapter's: under its "CHAPTER 1".
		expect(document.querySelector('.chapter-label')!.nextElementSibling!.matches('p.version')).toBe(true);
	});

	it('is plain text for a translation with no page of its own (imported, or read live)', () => {
		const nlt = { abbrev: 'NLT', translationName: 'New Living Translation' };
		expect(reader([content('romans', 10)], 0, false, nlt).version).toEqual(['New Living Translation (NLT)']);
		expect(document.querySelector('.head .version a')).toBeNull();
	});

	it('is the abbreviation alone for a translation with no other name', () => {
		expect(reader([content('romans', 10)], 0, false, { abbrev: 'MINE', translationName: 'MINE' }).version).toEqual(['MINE']);
	});

	it('is left out in focus mode, whose one quiet line already names it', () => {
		expect(reader([content('romans', 10)], 0, true).version).toEqual([]);
	});
});
