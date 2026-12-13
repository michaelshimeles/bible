/**
 * /compare/asv-vs-kjv: the American Standard Version and the King James Version side by side. A
 * short answer, a table, ten verses in both, questions and answers, and the sources. Each fact
 * comes from the core (crates/core/src/bundled.rs), LICENSES/README.md and LICENSES/bibles.md, or
 * from Wikipedia's article on the ASV, which the sentence that uses it links. Nothing about which
 * translation is better, and no claim about how either was translated that no source makes. The
 * verses are the core's text, and both translations are in the public domain (LICENSES/README.md).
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
		about: "eBible.org's copyright statements for the ASV and the KJV, word for word"
	},
	wikipedia: {
		name: 'Wikipedia: American Standard Version',
		href: 'https://en.wikipedia.org/wiki/American_Standard_Version',
		about: 'how the ASV came out of the revision of the KJV, when its copyright expired, and its use of "Jehovah"'
	}
} satisfies Record<string, { name: string; href: string; about: string }>;

/** Each text's dialect, as eBible.org's statement in LICENSES/bibles.md gives it. */
export const DIALECTS: Record<string, string> = { asv: 'Archaic American', kjv: 'Archaic British' };

const PAGE = COMPARISONS.find((p) => p.pair.join() === 'asv,kjv')!;

/** The page's data: its <head>, the answer at the top, the table, the verses, the questions and the sources. */
export async function asvVsKjv(c: Core) {
	const [asv, kjv] = await Promise.all(PAGE.pair.map((id) => c.load(id)));
	const pair = [asv, kjv];
	const verses = sideBySide(c, pair);
	const table = glance(pair);
	// After the language: the dialect of each text.
	table.rows.splice(3, 0, { label: 'Dialect (eBible.org)', cells: pair.map((t) => DIALECTS[t.id]) });

	const wikipedia = { text: 'Wikipedia', href: SOURCES.wikipedia.href };
	const answer: Rich = [
		`The ${asv.name} (${asv.abbrev}) is an English translation completed in 1901, rooted in the British work begun in 1870 to revise the King James Bible of 1611, according to `,
		wikipedia,
		`. The ${kjv.name} (${kjv.abbrev}) here is its ${kjv.year} standardized text, and eBible.org lists its dialect as archaic British and the ${asv.abbrev}'s as archaic American. `,
		`Both are free to read here, and the ${verses.length} verses below set them side by side.`
	];

	const faq: { question: string; answer: Rich }[] = [
		{
			question: `Is the ${asv.abbrev} public domain?`,
			answer: [
				'Yes. ',
				{ text: "eBible.org's copyright statement", href: SOURCES.bibles.href },
				' says: "The American Standard Version of the Holy Bible is in the Public Domain. Copy freely." ',
				wikipedia,
				' says it entered the public domain on January 1, 1957, when its copyright expired.'
			]
		},
		kjvPublicDomain(kjv, SOURCES.bibles.href),
		{
			question: `How is the ${asv.abbrev} related to the ${kjv.abbrev}?`,
			answer: [
				'According to ',
				wikipedia,
				`, the ${asv.abbrev} is rooted in the British work begun in 1870 to revise the King James Bible of 1611. That work produced the Revised Version in the UK in 1885. The ${asv.abbrev}'s New Testament was published in 1900, and its Old Testament completed it in 1901.`
			]
		},
		{
			question: `Does the ${asv.abbrev} say "Jehovah" where the ${kjv.abbrev} says "LORD"?`,
			answer: [
				'Yes. ',
				wikipedia,
				` says the ${asv.abbrev} renders the divine name as "Jehovah" in 6,823 places in its Old Testament, where the ${kjv.abbrev} mostly has "LORD". Psalm 23:1 below shows the difference.`
			]
		},
		readBoth(c, pair)
	];

	const title = `${asv.abbrev} vs ${kjv.abbrev}: Side-by-Side Bible Comparison${BRAND}`;
	const description = clip(
		`The ${asv.name} and the ${kjv.name} compared: ${verses.length} verses side by side, their editions and licences, and whether both are public domain.`,
		155
	);
	const meta: PageMeta = {
		title,
		description,
		path: PAGE.path,
		crumbs: [
			{ name: 'Home', path: '/' },
			{ name: `${asv.abbrev} vs ${kjv.abbrev}`, path: PAGE.path }
		],
		faq: faq.map((f) => ({ question: f.question, answer: plainText(f.answer) }))
	};

	return {
		meta,
		heading: `${asv.abbrev} vs ${kjv.abbrev}`,
		subheading: `${asv.name} and ${kjv.name}, side by side`,
		answer,
		table,
		verses,
		faq,
		sources: Object.values(SOURCES),
		notice: pair.map((t) => t.copyright)
	};
}
