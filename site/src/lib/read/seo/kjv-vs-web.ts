/**
 * /compare/kjv-vs-web: the King James Version and the World English Bible side by side. A short
 * answer, a table, ten verses in both, questions and answers, and the sources. Each fact comes
 * from the core (crates/core/src/bundled.rs), LICENSES/README.md and LICENSES/bibles.md, or from a
 * page in SOURCES, which the sentence that uses it links: Wikipedia's article on the WEB, and
 * Bridwell Library's page on the KJV's first edition. Nothing about which translation is better,
 * and no claim about how either was translated that no source makes. The verses are the core's
 * text, and both translations are in the public domain (LICENSES/README.md).
 *
 * Only the page's server load imports this, so no page's scripts carry its words.
 */
import { REPO_URL } from '#lib/config.js';
import type { Core } from '../core';
import { glance, kjvPublicDomain, plainText, readBoth, type Rich, sideBySide } from './comparison-page';
import { COMPARISONS } from './comparisons';
import { BRAND, clip, type PageMeta } from './meta';

/** What the page's facts rest on, beyond the core's own metadata. */
export const SOURCES = {
	licences: {
		name: 'LICENSES/README.md',
		href: `${REPO_URL}/blob/main/LICENSES/README.md`,
		about: "where each built-in translation's text comes from, and why it may be shared"
	},
	bibles: {
		name: 'LICENSES/bibles.md',
		href: `${REPO_URL}/blob/main/LICENSES/bibles.md`,
		about: "eBible.org's copyright statements for the KJV and the WEB, word for word"
	},
	wikipedia: {
		name: 'Wikipedia: World English Bible',
		href: 'https://en.wikipedia.org/wiki/World_English_Bible',
		about: 'when work on the WEB began and ended, the American Standard Version it revises, and its waived copyright'
	},
	bridwell: {
		name: 'Bridwell Library: First Edition of the King James Bible',
		href: 'https://bridwell.omeka.net/exhibits/show/prothrobible/english/kjv',
		about: 'the first edition, printed in London by Robert Barker in 1611'
	}
} satisfies Record<string, { name: string; href: string; about: string }>;

const PAGE = COMPARISONS.find((p) => p.pair.join() === 'kjv,web')!;
/** The page that sets the American Standard Version, which the WEB revises, beside the KJV. */
const ASV_PAGE = COMPARISONS.find((p) => p.pair.join() === 'asv,kjv')!;

/** The page's data: its <head>, the answer at the top, the table, the verses, the questions and the sources. */
export async function kjvVsWeb(c: Core) {
	const [kjv, web] = await Promise.all(PAGE.pair.map((id) => c.load(id)));
	const pair = [kjv, web];
	const verses = sideBySide(c, pair);
	const table = glance(pair);

	const wikipedia = { text: 'Wikipedia', href: SOURCES.wikipedia.href };
	const bridwell = { text: 'Bridwell Library', href: SOURCES.bridwell.href };
	const answer: Rich = [
		`The ${kjv.name} (${kjv.abbrev}) is an English translation first published in 1611, according to `,
		bridwell,
		`, and the text here is its ${kjv.year} standardized text. `,
		`The ${web.name} (${web.abbrev}) is an updated revision of the 1901 American Standard Version in modern English, begun in 1994 and completed in 2020, according to `,
		wikipedia,
		'. ',
		`Both are free to read here, and the ${verses.length} verses below set them side by side.`
	];

	const faq: { question: string; answer: Rich }[] = [
		{
			question: `Is the ${web.abbrev} public domain?`,
			answer: [
				'Yes. ',
				{ text: "eBible.org's copyright statement", href: SOURCES.bibles.href },
				` says: "The World English Bible is in the Public Domain. That means that it is not copyrighted." It adds that the name is eBible.org's trademark, for the unchanged text only. The ${web.abbrev} here keeps the words and leaves out only the footnotes, as `,
				{ text: 'LICENSES/README.md', href: SOURCES.licences.href },
				' notes. ',
				wikipedia,
				' lists its copyright as waived.'
			]
		},
		kjvPublicDomain(kjv, SOURCES.bibles.href),
		{
			question: `When were the ${kjv.abbrev} and the ${web.abbrev} completed?`,
			answer: [
				`The ${kjv.abbrev} was first published in 1611, when Robert Barker printed the first edition in London, according to `,
				bridwell,
				`. The ${kjv.abbrev} here is the ${kjv.year} standardized text. Work on the ${web.abbrev} began in 1994, its first draft came in 1997, and it was completed in 2020, according to `,
				wikipedia,
				`. The ${web.abbrev} here is eBible.org's 2020 stable text edition.`
			]
		},
		{
			question: `What is the ${web.abbrev} based on?`,
			answer: [
				'According to ',
				wikipedia,
				`, the ${web.abbrev} is an updated revision of the American Standard Version (ASV) of 1901. Michael Paul Johnson made it with help from volunteers, and his main goal became modernizing the ASV's language. To read the ASV beside the ${kjv.abbrev}, see `,
				{ text: 'ASV vs KJV', href: ASV_PAGE.path },
				'.'
			]
		},
		readBoth(c, pair)
	];

	const title = `${kjv.abbrev} vs ${web.abbrev}: Side-by-Side Bible Comparison${BRAND}`;
	const description = clip(
		`The ${kjv.name} and the ${web.name} compared: ${verses.length} verses side by side, each one's edition and licence, and whether both are public domain.`,
		155
	);
	const meta: PageMeta = {
		title,
		description,
		path: PAGE.path,
		crumbs: [
			{ name: 'Home', path: '/' },
			{ name: `${kjv.abbrev} vs ${web.abbrev}`, path: PAGE.path }
		],
		faq: faq.map((f) => ({ question: f.question, answer: plainText(f.answer) }))
	};

	return {
		meta,
		heading: `${kjv.abbrev} vs ${web.abbrev}`,
		subheading: `${kjv.name} and ${web.name}, side by side`,
		answer,
		table,
		verses,
		faq,
		sources: Object.values(SOURCES),
		notice: pair.map((t) => t.copyright)
	};
}
