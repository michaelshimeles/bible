/**
 * /compare/kjv-vs-bsb: the King James Version and the Berean Standard Bible side by side. A short
 * answer, a table, ten verses in both, questions and answers, and the sources. Each fact comes
 * from the core (crates/core/src/bundled.rs), LICENSES/README.md and LICENSES/bibles.md, or from a
 * page in SOURCES, which the answer that uses it links: the BSB's terms and FAQ on its own sites,
 * and Bridwell Library's page on the KJV's first edition. Nothing about which translation is
 * better, and no claim about how either was translated that no source makes. The verses are the
 * core's text, and both translations are in the public domain (LICENSES/README.md).
 *
 * Only the page's server load imports this, so no page's scripts carry its words.
 */
import { REPO_URL, SITE_NAME } from '#lib/config.js';
import type { Core } from '../core';
import { glance, kjvPublicDomain, plainText, readBoth, type Rich, sideBySide } from './comparison-page';
import { COMPARISONS } from './comparisons';
import { BRAND, clip, type PageMeta } from './meta';

export { EBIBLE_IDS, plainText, VERSES, type Linked, type Rich } from './comparison-page';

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
		about: "eBible.org's copyright statements for the KJV and the BSB, word for word"
	},
	terms: {
		name: 'Berean Bible: Terms and Conditions',
		href: 'https://berean.bible/terms.htm',
		about: "the BSB's dedication to the public domain on April 30, 2023"
	},
	faq: {
		name: 'Berean Bibles: FAQs',
		href: 'https://bereanbibles.com/about-berean-study-bible/faqs/',
		about: 'where the Berean Bible sits between word-for-word and thought-for-thought translations'
	},
	bridwell: {
		name: 'Bridwell Library: First Edition of the King James Bible',
		href: 'https://bridwell.omeka.net/exhibits/show/prothrobible/english/kjv',
		about: 'the first edition, printed in London by Robert Barker in 1611'
	}
} satisfies Record<string, { name: string; href: string; about: string }>;

const PAGE = COMPARISONS.find((p) => p.pair.join() === 'kjv,bsb')!;

/** The page's data: its <head>, the answer at the top, the table, the verses, the questions and the sources. */
export async function kjvVsBsb(c: Core) {
	const [kjv, bsb] = await Promise.all(PAGE.pair.map((id) => c.load(id)));
	const pair = [kjv, bsb];
	const verses = sideBySide(c, pair);
	const table = glance(pair);

	const answer = [
		`The ${kjv.name} (${kjv.abbrev}) is an English translation first published in 1611, and the text here is its ${kjv.year} standardized text, whose dialect eBible.org lists as archaic British.`,
		`The ${bsb.name} (${bsb.abbrev}) is a modern English translation, in the public domain since April 30, 2023.`,
		`Both are free to read here, and the ${verses.length} verses below set them side by side.`
	].join(' ');

	const faq: { question: string; answer: Rich }[] = [
		{
			question: `Is the ${bsb.abbrev} public domain?`,
			answer: [
				`Yes. BSB Publishing and the Berean Bible Translation Committee dedicated the ${bsb.name} to the public domain on April 30, 2023. `,
				{ text: 'Its terms', href: SOURCES.terms.href },
				' say: "The Berean Bible and Majority Bible texts are officially dedicated to the public domain as of April 30, 2023. All uses are freely permitted."'
			]
		},
		kjvPublicDomain(kjv, SOURCES.bibles.href),
		{
			question: `When was the ${kjv.abbrev} first published?`,
			answer: [
				'In 1611. Robert Barker printed the first edition in London that year, according to ',
				{ text: 'Bridwell Library', href: SOURCES.bridwell.href },
				`. The ${kjv.abbrev} on ${SITE_NAME} is the ${kjv.year} standardized text, from eBible.org.`
			]
		},
		{
			question: `Is the ${bsb.abbrev} a word-for-word translation?`,
			answer: [
				{ text: 'The Berean Bible FAQ', href: SOURCES.faq.href },
				` says: "The Berean Bible lies somewhere near the middle of the range from 'Word for Word' (Literal) Translations to 'Thought for Thought' (Dynamic) Translations. The literal and interlinear tiers are strict word-for-word translations."`
			]
		},
		readBoth(c, pair)
	];

	const title = `${kjv.abbrev} vs ${bsb.abbrev}: Side-by-Side Bible Comparison${BRAND}`;
	const description = clip(
		`The ${kjv.name} and the ${bsb.name} compared: ${verses.length} verses side by side, each one's edition and licence, and whether both are public domain.`,
		155
	);
	const meta: PageMeta = {
		title,
		description,
		path: PAGE.path,
		crumbs: [
			{ name: 'Home', path: '/' },
			{ name: `${kjv.abbrev} vs ${bsb.abbrev}`, path: PAGE.path }
		],
		faq: faq.map((f) => ({ question: f.question, answer: plainText(f.answer) }))
	};

	return {
		meta,
		heading: `${kjv.abbrev} vs ${bsb.abbrev}`,
		subheading: `${kjv.name} and ${bsb.name}, side by side`,
		answer,
		table,
		verses,
		faq,
		sources: Object.values(SOURCES),
		notice: pair.map((t) => t.copyright)
	};
}
