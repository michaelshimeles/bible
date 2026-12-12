// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReadApp } from '../app.svelte';
import { BOOKS, bookFromSlug } from '../books';
import type { Core, TranslationInfo, VerseContent } from '../core';
import PageLinks from './PageLinks.svelte';

/** The app the links read (getApp's context comes from Shell.svelte in the reader). */
let app: ReadApp;
vi.mock('../app.svelte', async (original) => ({
	...(await original<typeof import('../app.svelte')>()),
	getApp: () => app
}));

const translation = (id: string): TranslationInfo => ({
	id,
	abbrev: id.toUpperCase(),
	name: id,
	language: 'en',
	license: 'Public domain',
	copyright: '',
	year: null,
	description: null,
	redLetters: false,
	headings: true,
	size: null
});

/** A chapter's index, from 0 (`chapter('psalms', 117)`). */
const chapter = (slug: string, n: number) => bookFromSlug(BOOKS, slug)!.firstChapter + n - 1;
const FIRST_JOHN_4 = chapter('1-john', 4);
const PSALM_117 = chapter('psalms', 117);

/** Reading `id` at 1 John 4, the chapter in the address, before the core has started. */
function reader(id = 'kjv'): ReadApp {
	return new ReadApp({
		sections: [],
		translations: ['kjv', 'web', 'bsb', 'asv'].map(translation),
		translation: id,
		chapter: FIRST_JOHN_4,
		content: { index: FIRST_JOHN_4, book: 62, chapter: 4, status: { type: 'ready' }, bookName: '1 John', bookTitle: '', blocks: [] },
		label: '1 John 4',
		short: '1 Jn 4'
	});
}

/** The core, with `id` loaded: Psalm 117 has two verses, every other chapter three. */
function start(id: string) {
	const verses = (_: string, index: number): VerseContent[] =>
		Array.from({ length: index === PSALM_117 ? 2 : 3 }, (_, i) => ({ number: i + 1, numberEnd: i + 1, title: null, runs: [] }));
	app.core = { bundled: ['kjv', 'web', 'bsb', 'asv'], books: BOOKS, verses } as unknown as Core;
	app.loaded.add(id);
}

/** The server's numbers and topics for 1 John 4 in the KJV. */
const page = (id = 'kjv') => ({
	translation: id,
	chapter: FIRST_JOHN_4,
	verses: id === 'asv' ? [] : Array.from({ length: 21 }, (_, i) => i + 1),
	topics:
		id === 'kjv' || id === 'bsb'
			? [
					{ name: 'Love', href: '/topics/love', verses: 'verses 7–8 and 19' },
					{ name: "God's Love", href: '/topics/gods-love', verses: 'verses 9–10 and 16' },
					{ name: 'Fear', href: '/topics/fear', verses: 'verse 18' }
				]
			: []
});

let links: ReturnType<typeof mount> | undefined;

afterEach(() => {
	if (links) unmount(links);
	links = undefined;
	document.body.innerHTML = '';
});

function show(props: { page?: ReturnType<typeof page> }) {
	links = mount(PageLinks, { target: document.body, props });
	flushSync();
}

/** The verses nav's label and its links, or null without one. */
function verseNav() {
	const nav = document.querySelector<HTMLElement>('nav[aria-label^="Verses in"]');
	if (!nav) return null;
	const a = [...nav.querySelectorAll('a')];
	return { label: nav.getAttribute('aria-label'), hrefs: a.map((l) => l.getAttribute('href')), text: a.map((l) => l.textContent) };
}

describe("the chapter's verse links", () => {
	it("show the page's verses before the core starts, as the server drew them", () => {
		app = reader();
		show({ page: page() });
		const nav = verseNav()!;
		expect(nav.label).toBe('Verses in 1 John 4');
		expect(nav.hrefs).toHaveLength(21);
		expect(nav.hrefs[0]).toBe('/read/kjv/1-john/4/1');
		expect(nav.hrefs[20]).toBe('/read/kjv/1-john/4/21');
		expect(nav.text[0]).toBe('1 John 4:1');
		// Apart from the chapter navigation, which they don't change.
		expect(document.querySelector('nav[aria-label="Chapter navigation"]')).not.toBeNull();
	});

	it("aren't the page's for another chapter or translation before the core starts", () => {
		app = reader();
		app.here = { chapter: PSALM_117, verse: 1 };
		show({ page: page() });
		expect(verseNav()).toBeNull();
		unmount(links!);
		app = reader('web');
		show({ page: page() });
		expect(verseNav()).toBeNull();
	});

	it('follow the chapter being read once the core has its translation', () => {
		app = reader();
		show({ page: page() });
		start('kjv');
		flushSync();
		expect(verseNav()!.hrefs).toEqual(['/read/kjv/1-john/4/1', '/read/kjv/1-john/4/2', '/read/kjv/1-john/4/3']);
		app.here = { chapter: PSALM_117, verse: 1 };
		flushSync();
		const nav = verseNav()!;
		expect(nav.label).toBe('Verses in Psalm 117');
		expect(nav.hrefs).toEqual(['/read/kjv/psalms/117/1', '/read/kjv/psalms/117/2']);
		expect(nav.text).toEqual(['Psalm 117:1', 'Psalm 117:2']);
	});

	it('are left out in a translation whose verses have no pages', () => {
		app = reader('asv');
		show({ page: page('asv') });
		expect(verseNav()).toBeNull();
		start('asv');
		flushSync();
		expect(verseNav()).toBeNull();
	});

	it('are left out without the page’s numbers (a page that names no chapter)', () => {
		app = reader();
		show({});
		expect(verseNav()).toBeNull();
	});
});

/** The topics nav's label and its items, or null without one. */
function topicNav() {
	const nav = document.querySelector<HTMLElement>('nav[aria-label^="Topics in"]');
	if (!nav) return null;
	const items = [...nav.querySelectorAll('li')];
	return {
		label: nav.getAttribute('aria-label'),
		reload: nav.hasAttribute('data-sveltekit-reload'),
		hrefs: items.map((li) => li.querySelector('a')?.getAttribute('href')),
		links: items.map((li) => li.querySelector('a')?.textContent),
		text: items.map((li) => li.textContent)
	};
}

describe("the chapter's topic links", () => {
	it("show the page's topics, with the verses each lists", () => {
		app = reader();
		show({ page: page() });
		expect(topicNav()).toEqual({
			label: 'Topics in 1 John 4',
			reload: true,
			hrefs: ['/topics/love', '/topics/gods-love', '/topics/fear'],
			links: ['Love', "God's Love", 'Fear'],
			text: ['Love (verses 7–8 and 19)', "God's Love (verses 9–10 and 16)", 'Fear (verse 18)']
		});
	});

	it("stay once the core starts, and only while the page's chapter is being read", () => {
		app = reader();
		show({ page: page() });
		start('kjv');
		flushSync();
		expect(topicNav()!.hrefs).toHaveLength(3);
		// Only the server knows a chapter's topics: none for the next one, the page's again on return.
		app.here = { chapter: PSALM_117, verse: 1 };
		flushSync();
		expect(topicNav()).toBeNull();
		app.here = { chapter: FIRST_JOHN_4, verse: 1 };
		flushSync();
		expect(topicNav()!.label).toBe('Topics in 1 John 4');
	});

	it("aren't the page's in another translation", () => {
		app = reader('web');
		show({ page: page() });
		expect(topicNav()).toBeNull();
	});

	it('are left out when the chapter has none, or the page names no chapter', () => {
		app = reader('web');
		show({ page: page('web') });
		expect(topicNav()).toBeNull();
		// The verse links are still there.
		expect(verseNav()).not.toBeNull();
		unmount(links!);
		app = reader();
		show({});
		expect(topicNav()).toBeNull();
	});
});
