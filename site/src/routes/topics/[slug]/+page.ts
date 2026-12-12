import { error } from '@sveltejs/kit';
import { SITE_NAME } from '#lib/config.js';
import { bookSlug, chapterPath } from '#lib/read/books.js';
import { core } from '#lib/read/core.js';
import { runsText } from '#lib/read/seo/meta.js';
import { hasVersePages, verseHref } from '#lib/read/seo/pages.js';
import { TOPIC_TRANSLATIONS, TOPICS_PATH, topicName, topicPath, topics } from '#lib/topics/index.js';
import { passageRef, passages, summary, verseList } from '#lib/topics/page.js';
import type { EntryGenerator, PageLoad } from './$types';

/**
 * A topic from lib/topics/topics.json, each verse in the KJV and the BSB with links to its pages and
 * its chapter, set out by testament in the Bible's order (lib/topics/page.ts): a plain page, no app
 * (see the verse page's +page.ts). The verses' text comes from the core here, as the page is
 * prerendered. Its JSON-LD names the same verses, in the same order, as an ItemList.
 */
export const prerender = true;
export const csr = false;

export const entries: EntryGenerator = async () => (await topics()).map(({ slug }) => ({ slug }));

export const load: PageLoad = async ({ params }) => {
	const all = await topics();
	const topic = all.find((t) => t.slug === params.slug);
	if (!topic) error(404, 'No such topic');
	// Anything in the file the core disagrees with stops the build rather than printing a wrong or
	// empty verse. validate.mjs checks the same things; this is for an edit that skipped it.
	const wrong = (why: string) => new Error(`topics.json: ${topic.slug}: ${why} (run build.mjs and validate.mjs)`);
	if (!topic.title.endsWith(` | ${SITE_NAME}`)) throw wrong(`the title doesn't end in " | ${SITE_NAME}"`);
	// Both say how many verses the page lists.
	const count = `${topic.verses.length} `;
	if (!topic.title.startsWith(count) || !topic.description.startsWith(count))
		throw wrong(`the title and the description don't start with its ${topic.verses.length} verses`);
	const c = await core();
	const translations = await Promise.all(TOPIC_TRANSLATIONS.map((id) => c.load(id)));
	const verses = topic.verses.map((v) => {
		const book = c.books[v.book_index];
		if (!book || bookSlug(book) !== v.book_slug || v.chapter < 1 || v.chapter > book.chapters)
			throw wrong(`${v.ref} isn't a chapter the core has`);
		const index = book.firstChapter + v.chapter - 1;
		return {
			ref: v.ref,
			book: book.index,
			bookName: book.name,
			newTestament: book.newTestament,
			chapter: v.chapter,
			verse: v.verse,
			index,
			texts: translations.map((t) => {
				const runs = c.verse(t.id, { book: book.index, chapter: v.chapter, verse: v.verse })?.runs;
				if (!runs || !runsText(runs)) throw wrong(`${v.ref} isn't in the ${t.abbrev}`);
				return { runs, href: verseHref(c.books, t.id, index, v.verse) };
			})
		};
	});
	// Each testament's verses in the Bible's order, a run of verses in one chapter as one passage. Its
	// reference opens the chapter at it in the first translation; each translation's name opens the
	// verse's own page, or the chapter at a passage, whose verse numbers link their own pages.
	const sections = [
		{ id: 'old-testament', name: 'Old Testament', newTestament: false },
		{ id: 'new-testament', name: 'New Testament', newTestament: true }
	]
		.map(({ id, name, newTestament }) => {
			const mine = verses.filter((v) => v.newTestament === newTestament);
			return {
				id,
				name,
				count: mine.length,
				passages: passages(mine).map((run) => {
					const first = run[0];
					const ref = passageRef(first, run[run.length - 1]);
					return {
						ref,
						href: chapterPath(c.books, translations[0].id, first.index, first.verse),
						texts: translations.map((t, i) => ({
							id: t.id,
							abbrev: t.abbrev,
							label: `${ref} in the ${t.abbrev}`,
							href: run.length === 1 ? first.texts[i].href : chapterPath(c.books, t.id, first.index, first.verse),
							verses: run.map((v) => ({
								ref: v.ref,
								number: v.verse,
								label: `${v.ref} in the ${t.abbrev}`,
								runs: v.texts[i].runs,
								href: v.texts[i].href
							}))
						}))
					};
				})
			};
		})
		.filter((s) => s.count > 0);
	const path = topicPath(topic.slug);
	const heading = `Bible Verses About ${topic.topic}`;
	// Each verse's own page in the first translation (the KJV), as the page links it: from its number
	// in a passage, or from the translation's name beside a verse on its own. A translation without
	// verse pages links its chapters instead, which aren't the verses' pages: then there's no list.
	const shown = sections.flatMap((s) => s.passages.flatMap((p) => p.texts[0].verses));
	const list = hasVersePages(c.bundled, translations[0].id) ? verseList(path, heading, shown) : undefined;
	return {
		meta: {
			title: topic.title,
			description: topic.description,
			path,
			crumbs: [
				{ name: 'Home', path: '/' },
				{ name: 'Topics', path: TOPICS_PATH },
				{ name: topicName(topic), path }
			],
			mainEntity: list
		},
		heading,
		summary: summary(verses, translations),
		intro: topic.intro,
		notice: translations.map((t) => t.copyright),
		sections,
		related: topic.related.map((slug) => {
			const r = all.find((t) => t.slug === slug);
			if (!r) throw wrong(`its related topic "${slug}" doesn't exist`);
			return { name: topicName(r), href: topicPath(slug) };
		})
	};
};
