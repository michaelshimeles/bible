import { error } from '@sveltejs/kit';
import { bookFromSlug, bookPath, bookSlug, chapterPath } from '#lib/read/books.js';
import { core } from '#lib/read/core.js';
import { bookTitle, clip, crumbs, pageLanguage, runsText } from '#lib/read/seo/meta.js';
import * as es from '#lib/read/seo/spanish.js';
import { bookPages } from '#lib/read/seo/pages.js';
import { contentOptions, defaultTypography } from '#lib/read/settings.js';
import { topicName, topicPath, topicsInBook, verseCount } from '#lib/topics/index.js';
import type { EntryGenerator, PageLoad } from './$types';

/**
 * A book's chapters, each with its opening words, and the topics that list its verses: a plain
 * page, no app (see the verse page's +page.ts).
 */
export const prerender = true;
export const csr = false;

export const entries: EntryGenerator = async () =>
	bookPages(await core()).map(({ translation, book }) => ({ translation, book: bookSlug(book) }));

export const load: PageLoad = async ({ params }) => {
	const c = await core();
	const id = params.translation;
	const book = bookFromSlug(c.books, params.book);
	if (!c.bundled.includes(id) || !book) error(404, 'No such book');
	const translations = await Promise.all(c.bundled.map((t) => c.load(t)));
	const info = translations.find((t) => t.id === id)!;
	// "Juan" in a Spanish text: the book, its chapters and its neighbours as the translation names
	// them. Addresses keep the English names.
	const name = c.bookName(id, book);
	const first = c.chapter(id, book.firstChapter, contentOptions(defaultTypography()));
	const chapters = Array.from({ length: book.chapters }, (_, i) => {
		const index = book.firstChapter + i;
		const opening = c.verses(id, index)[0];
		return {
			n: i + 1,
			label: c.chapterLabel(id, index),
			href: chapterPath(c.books, id, index),
			opening: opening ? clip(runsText(opening.runs), 120) : ''
		};
	});
	const neighbour = (i: number) => {
		const b = c.books[i];
		return b && { name: c.bookName(id, b), href: bookPath(id, b) };
	};
	const intro = first.bookTitle && first.bookTitle !== name ? `${first.bookTitle}. ` : '';
	// A Spanish translation's book is titled and described in Spanish (seo/spanish.ts).
	const language = pageLanguage(info);
	const lead =
		language === 'es'
			? es.bookDescription(name, book.chapters, info)
			: `Read the book of ${name} in the ${info.name}, ${book.chapters === 1 ? 'its one chapter' : `all ${book.chapters} chapters`}, free online.`;

	return {
		meta: {
			title: language === 'es' ? es.bookTitle(name, info) : bookTitle({ ...book, name }, info.abbrev),
			description: clip(`${intro}${lead} ${chapters[0].opening}`, 155),
			path: bookPath(id, book),
			crumbs: crumbs(info, book, undefined, undefined, name),
			language
		},
		info,
		book: { name, title: first.bookTitle, chapters: book.chapters },
		chapters,
		prev: neighbour(book.index - 1),
		next: neighbour(book.index + 1),
		others: translations
			.filter((t) => t !== info)
			.map((t) => ({ abbrev: t.abbrev, name: t.name, href: bookPath(t.id, book) })),
		// The topics that list its verses, and how many, in a translation whose pages link to them
		// (topics/index.ts).
		topics: (await topicsInBook(id, book.index)).map((t) => ({
			name: topicName(t.topic),
			href: topicPath(t.topic.slug),
			verses: verseCount(t.verses)
		}))
	};
};
