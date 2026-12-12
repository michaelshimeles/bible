import { error } from '@sveltejs/kit';
import { bookOf, chapterFromPath, chapterPath } from '#lib/read/books.js';
import { core, DEFAULT_CHAPTER, DEFAULT_TRANSLATION } from '#lib/read/core.js';
import { chapterDescription, chapterTitle, crumbs, pageLanguage, readerMeta } from '#lib/read/seo/meta.js';
import { chapterVerses } from '#lib/read/seo/pages.js';
import * as es from '#lib/read/seo/spanish.js';
import { contentOptions, defaultTypography } from '#lib/read/settings.js';
import { topicName, topicPath, topicsInChapter, verseNumbers } from '#lib/topics/index.js';
import type { LayoutServerLoad } from './$types';

/**
 * Every reader page carries its chapter, typeset with the default settings, so it hydrates at once;
 * the core loads in the background for everything else. /read carries John 1 until the saved place
 * loads or the welcome opens. It is the reader's own page, so it is its own canonical address and
 * has its own title and description.
 */
export const load: LayoutServerLoad = async ({ params }) => {
	const c = await core();
	const translations = await Promise.all(c.bundled.map((id) => c.load(id)));
	const translation = params.translation ?? DEFAULT_TRANSLATION;
	if (!c.bundled.includes(translation)) error(404, 'No such translation');
	let chapter = DEFAULT_CHAPTER;
	if (params.book && params.chapter) {
		const index = chapterFromPath(c.books, params.book, params.chapter);
		if (index === null) error(404, 'No such chapter');
		chapter = index;
	}
	const content = c.chapter(translation, chapter, contentOptions(defaultTypography()));
	const info = translations.find((t) => t.id === translation)!;
	const book = bookOf(c.books, chapter);
	const n = chapter - book.firstChapter + 1;
	// "Juan 3" in a Spanish text: the book as the translation names it.
	const label = c.chapterLabel(translation, chapter);
	return {
		translations,
		sections: c.sections,
		translation,
		chapter,
		content,
		restore: !params.book,
		path: chapterPath(c.books, translation, chapter),
		label,
		short: `${c.bookAbbrev(translation, book)} ${n}`,
		// In Spanish for a Spanish text (seo/spanish.ts).
		title: pageLanguage(info) === 'es' ? es.chapterTitle(label, info) : chapterTitle(label, info.abbrev),
		description: chapterDescription(label, info.abbrev, c.verses(translation, chapter)),
		crumbs: crumbs(info, book, n, undefined, c.bookName(translation, book)),
		// The numbers of the chapter's verse pages, which its page links to (chrome/PageLinks.svelte).
		// /read names no chapter, so it links to none.
		verses: params.book ? chapterVerses(c, translation, chapter) : [],
		// The topics that list its verses, which its page links to as well, in a translation whose pages
		// link to them and that numbers the chapter as they do (topics/index.ts). /read names no
		// chapter, so it has none.
		topics: params.book
			? (await topicsInChapter(c, translation, book.index, n)).map((t) => ({
					name: topicName(t.topic),
					href: topicPath(t.topic.slug),
					verses: verseNumbers(t.verses)
				}))
			: [],
		...(params.book ? {} : readerMeta(translations))
	};
};
