/**
 * /compare: every English translation on the site, and the pages that set two of them side by side
 * (comparisons.ts). A short answer, a link to each comparison page, a table of the English
 * translations by edition year, three verses in all of them, questions and answers, and the
 * sources. Each fact comes from the core's metadata (crates/core/src/bundled.rs and xtask's), from
 * LICENSES/README.md or from LICENSES/bibles.md, eBible.org's copyright statements. Nothing about
 * which translation is better, and no claim about how one was translated. The verses are the
 * core's text, and every bundled translation is in the public domain (LICENSES/README.md).
 *
 * Only the page's server load imports this, so no page's scripts carry its words.
 */
import { NAME, REPO_URL, SITE_NAME } from '#lib/config.js';
import { translationPath } from '../books';
import type { Core, TranslationInfo, VerseRef } from '../core';
import { byEditionYear } from './compare';
import { plainText, type Rich, sideBySide, VERSES } from './comparison-page';
import { COMPARE_PATH, COMPARISONS } from './comparisons';
import { BRAND, type PageMeta } from './meta';

/** What the page's facts rest on, beyond the core's own metadata. */
export const SOURCES = {
	licences: {
		name: 'LICENSES/README.md',
		href: `${REPO_URL}/blob/main/LICENSES/README.md`,
		about: "where each built-in translation's text comes from, its edition, and why it may be shared"
	},
	bibles: {
		name: 'LICENSES/bibles.md',
		href: `${REPO_URL}/blob/main/LICENSES/bibles.md`,
		about: "eBible.org's copyright statement for each translation, word for word"
	},
	ebible: {
		name: 'eBible.org',
		href: 'https://ebible.org/',
		about: "where the text of every translation here comes from (LICENSES/README.md gives each one's id there)"
	}
} satisfies Record<string, { name: string; href: string; about: string }>;

/** The verses set out in every English translation: Genesis 1:1, Psalm 23:1 and John 3:16. */
export const HUB_VERSES: VerseRef[] = [VERSES[0], VERSES[1], VERSES[6]];

const primary = (language: string) => language.split(/[-_]/)[0].toLowerCase();
const english = (t: TranslationInfo) => primary(t.language) === 'en';

/** "a, b and c". */
const and = (items: string[]) => (items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items.at(-1)}` : items.join(''));

/** Links in a sentence, joined as `and` joins words. */
function andLinks(links: { text: string; href: string }[]): Rich {
	return links.flatMap((l, i) => [i === 0 ? '' : i === links.length - 1 ? ' and ' : ', ', l]).filter((w) => w !== '');
}

/** The page's data: its <head>, the answer, the comparison pages, the table, the verses, the questions and the sources. */
export async function compareHub(c: Core) {
	const all = await Promise.all(c.bundled.map((id) => c.load(id)));
	const byId = (id: string) => all.find((t) => t.id === id)!;
	// In the reader's order (the core's), and by edition year for the table.
	const ours = all.filter(english);
	const others = all.filter((t) => !english(t));
	// "2 Spanish": how many of the others are in each language, named in English.
	const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
	const otherLanguages = [...new Set(others.map((t) => primary(t.language)))].map((code) => ({
		name: languageNames.of(code) ?? code,
		count: others.filter((t) => primary(t.language) === code).length
	}));
	const dated = byEditionYear(ours);
	const n = ours.length;
	const first = dated[0];
	const last = dated.at(-1)!;
	const verses = sideBySide(c, dated, HUB_VERSES);

	const pages = COMPARISONS.filter((p) => p.pair.every((id) => ours.some((t) => t.id === id))).map((p) => {
		const [a, b] = p.pair.map(byId);
		return {
			href: p.path,
			title: `${a.abbrev} vs ${b.abbrev}`,
			names: `${a.name} and ${b.name}`,
			summary: `The ${a.abbrev}'s ${a.year} edition and the ${b.abbrev}'s ${b.year} edition: ${sideBySide(c, [a, b]).length} verses side by side, a table of each one's edition and licence, and questions answered with sources.`
		};
	});
	const pageLinks = pages.map((p) => ({ text: p.title, href: p.href }));
	// The translations the comparison pages set side by side, by edition year.
	const compared = dated.filter((t) => COMPARISONS.some((p) => p.pair.includes(t.id)));
	const red = compared.filter((t) => t.redLetters);
	const plain = compared.filter((t) => !t.redLetters);
	// The KJV's licence is the only one with a place in it.
	const ukOnly = ours.filter((t) => /outside the United Kingdom/.test(t.license));

	const answer: Rich = [
		`${SITE_NAME} has ${n} English Bible translations built in, free to read and compare online: ${and(ours.map((t) => `${t.name} (${t.abbrev})`))}. `,
		`All ${n} are in the public domain${ukOnly.length ? ` (the ${and(ukOnly.map((t) => t.abbrev))} outside the United Kingdom)` : ''}, and the editions here run from ${first.year} to ${last.year}. `,
		`Open a side-by-side comparison below, or see all ${n} in one table and ${verses.length} verses in each.`
	];

	const faq: { question: string; answer: Rich }[] = [
		{
			question: `Which Bible translations can I compare on ${SITE_NAME}?`,
			answer: [
				`${n} English translations, all in the public domain: `,
				...andLinks(ours.map((t) => ({ text: `${t.name} (${t.abbrev})`, href: translationPath(t.id) }))),
				`. Each has a page to read it chapter by chapter, and ${pages.length} pages set two of them side by side: `,
				...andLinks(pageLinks),
				'.',
				...(others.length
					? [
							` The site has ${and(otherLanguages.map((l) => `${l.count} ${l.name}`))} ${others.length === 1 ? 'translation' : 'translations'} too: `,
							...andLinks(others.map((t) => ({ text: t.name, href: translationPath(t.id) }))),
							'.'
						]
					: [])
			]
		},
		{
			question: 'Are these translations in the public domain?',
			answer: [
				'Yes. ',
				{ text: 'LICENSES/README.md', href: SOURCES.licences.href },
				` lists every translation built into ${SITE_NAME} as public domain, and the copyright statement of each one's source on eBible.org, copied in `,
				{ text: 'LICENSES/bibles.md', href: SOURCES.bibles.href },
				', says "Public Domain".',
				...ukOnly.map(
					(t) =>
						` The ${t.abbrev} is the exception in the United Kingdom, where the Crown's letters patent mean printing it needs permission; eBible.org says that decree "has no effect outside of the UK, where this work is firmly in the Public Domain."`
				)
			]
		},
		{
			question: 'Which translation here has the earliest edition, and which the latest?',
			answer: [
				`By edition year, the earliest is the ${first.name} (${first.year}) and the latest is the ${last.name} (${last.year}). The table above lists all ${n} in order. An edition year is the year of the text this site follows, not always when a translation first appeared: `,
				{ text: 'LICENSES/README.md', href: SOURCES.licences.href },
				" gives 1862 and 1898 for Young's Literal Translation, and 1867 and 1890 for the Darby Translation."
			]
		},
		{
			question: `How do the ${and(compared.map((t) => t.abbrev))} differ?`,
			answer: [
				`On this site, ${and(compared.map((t) => `the ${t.abbrev} is the ${t.year} edition`))}. `,
				red.length && plain.length
					? `Of these, ${and(red.map((t) => `the ${t.abbrev}`))} mark the words of Christ in red; ${and(plain.map((t) => `the ${t.abbrev}`))} don't. `
					: '',
				'To see how their wording differs, read them verse by verse: ',
				...andLinks(pageLinks),
				'. Each page cites its sources.'
			].filter((w) => w !== '')
		},
		{
			question: 'Can I read two translations side by side in the reader?',
			answer: [
				'Yes, free and with no account. Open ',
				{ text: 'the web reader', href: '/read' },
				`, then its translation menu, and under Parallel view pick the translations to read beside the one you have open. The ${n} English translations are built into `,
				{ text: `${NAME} for Mac`, href: '/download' },
				' too, where they work offline.'
			]
		}
	];

	const title = `Compare Bible Translations Side by Side${BRAND}`;
	const description = `Compare ${n} public-domain English Bible translations side by side: ${and(ours.map((t) => t.abbrev))}, with each one's edition, licence and sample verses.`;
	const meta: PageMeta = {
		title,
		description,
		path: COMPARE_PATH,
		crumbs: [
			{ name: 'Home', path: '/' },
			{ name: 'Compare translations', path: COMPARE_PATH }
		],
		faq: faq.map((f) => ({ question: f.question, answer: plainText(f.answer) }))
	};

	return {
		meta,
		heading: 'Compare Bible Translations Side by Side',
		subheading: `${n} public-domain English translations, free to read online`,
		answer,
		pages,
		table: {
			caption: `English Bible translations on ${SITE_NAME} in order of edition year, earliest first`,
			columns: ['Translation', 'Abbreviation', 'Edition', 'Licence', 'Words of Christ in red'],
			rows: dated.map((t) => ({
				id: t.id,
				name: t.name,
				href: translationPath(t.id),
				cells: [t.abbrev, t.year ? String(t.year) : '', t.license, t.redLetters ? 'Yes' : 'No']
			}))
		},
		verses,
		faq,
		sources: Object.values(SOURCES),
		notice: dated.map((t) => t.copyright)
	};
}
