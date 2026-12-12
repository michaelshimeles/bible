/**
 * The end of a translation's page (/read/kjv): every translation on the site in a table, then
 * John 3:16 in this one and three others. Each cell is what the core says of a translation: its
 * name, language, year (crates/core/src/bundled.rs), licence and whether its text marks the words
 * of Christ, which the reader then shows in red. Nothing about how literal or easy to read a
 * translation is. No italics or headings either: the core's italic runs mix the translators'
 * additions, "Selah" and the source's own italics, and its headings flag counts Psalm titles too.
 * The verses are the core's text, and every bundled translation is in the public domain
 * (LICENSES/README.md). A Spanish translation's page has the section in Spanish. Where a page sets
 * this translation beside another (comparisons.ts), the other's row and the end of the table link
 * to it. The table's rows go by edition year, oldest first.
 *
 * Only the translation's page imports this, so the reader's own pages don't download its words.
 */
import { translationPath } from '../books';
import type { Core, TranslationInfo, VerseRef } from '../core';
import { comparisonsOf } from './comparisons';
import { pageLanguage, type PageLanguage } from './meta';
import { verseHref } from './pages';

interface Words {
	heading: (abbrev: string) => string;
	/** The table's caption: the order of its rows. */
	caption: string;
	/** The table's columns: the translation, its language, edition, licence and red letters. */
	columns: [string, string, string, string, string];
	yes: string;
	no: string;
	/** "and", to end a list. */
	and: string;
	/** "John 3:16 in KJV, WEB, BSB and ASV". */
	sample: (label: string, abbrevs: string) => string;
	/** A licence as the core gives it ("Public Domain"), in the page's language. */
	licence: (license: string) => string;
}

/** Each licence the core gives a bundled translation, in Spanish. */
const LICENCES_ES: Record<string, string> = {
	'Public Domain': 'Dominio público',
	'Public Domain (outside the United Kingdom)': 'Dominio público (fuera del Reino Unido)',
	'Public Domain (dedicated April 30, 2023)': 'Dominio público (desde el 30 de abril de 2023)'
};

const WORDS: Record<PageLanguage, Words> = {
	en: {
		heading: (abbrev) => `Compare ${abbrev} with other translations`,
		caption: 'Bible translations on this site in order of edition year, oldest first',
		columns: ['Translation', 'Language', 'Edition', 'Licence', 'Words of Christ in red'],
		yes: 'Yes',
		no: 'No',
		and: 'and',
		sample: (label, abbrevs) => `${label} in ${abbrevs}`,
		licence: (license) => license
	},
	es: {
		heading: (abbrev) => `Compara la ${abbrev} con otras traducciones`,
		caption: 'Traducciones de la Biblia en este sitio por año de edición, de la más antigua a la más reciente',
		columns: ['Traducción', 'Idioma', 'Edición', 'Licencia', 'Palabras de Cristo en rojo'],
		yes: 'Sí',
		no: 'No',
		and: 'y',
		sample: (label, abbrevs) => `${label} en ${abbrevs}`,
		licence: (license) => LICENCES_ES[license] ?? license
	}
};

/** The verse the page shows in several translations: John 3:16. */
const SAMPLE: VerseRef = { book: 42, chapter: 3, verse: 16 };

/** How many other translations show the verse beside the page's own. */
const SAMPLE_OTHERS = 3;

const primary = (language: string) => language.split(/[-_]/)[0].toLowerCase();

/**
 * `translations` in order of the year of their edition, oldest first. Those of the same year keep
 * their order. Those without a year, whose cell the table leaves blank, come last in their order.
 */
export function byEditionYear<T extends Pick<TranslationInfo, 'year'>>(translations: T[]): T[] {
	const year = (t: T) => t.year || Infinity;
	return translations
		.map((t, i) => ({ t, i }))
		.sort((a, b) => (year(a.t) === year(b.t) ? a.i - b.i : year(a.t) - year(b.t)))
		.map(({ t }) => t);
}

/**
 * The section for `info`'s page: a row for each of `translations`, in order of edition year, and
 * the verse in `info` and three others, those in its own language first, each group in the
 * reader's order.
 */
export function translationCompare(c: Core, info: TranslationInfo, translations: TranslationInfo[]) {
	const language = pageLanguage(info);
	const words = WORDS[language];
	const names = new Intl.DisplayNames([language], { type: 'language' });
	const languageName = (code: string) => {
		const name = names.of(code) ?? code;
		return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
	};
	// The pages that set this translation beside another, both on the site: "KJV vs BSB". Those
	// pages are in English, and so are their links.
	const abbrev = (id: string) => translations.find((t) => t.id === id)?.abbrev;
	const versus = comparisonsOf(info.id)
		.filter((p) => p.pair.every(abbrev))
		.map((p) => {
			const [a, b] = p.pair.map((id) => abbrev(id)!);
			return { href: p.path, with: p.pair.find((id) => id !== info.id)!, short: `${a} vs ${b}`, label: `Compare ${a} and ${b} side by side` };
		});
	const rows = byEditionYear(translations).map((t) => {
		const page = versus.find((v) => v.with === t.id);
		return {
			id: t.id,
			abbrev: t.abbrev,
			name: t.name,
			// Its own row isn't a link.
			href: t.id === info.id ? null : translationPath(t.id),
			versus: page ? { href: page.href, label: page.short } : null,
			cells: [languageName(t.language), t.year ? String(t.year) : '', words.licence(t.license), t.redLetters ? words.yes : words.no]
		};
	});

	const index = c.books[SAMPLE.book].firstChapter + SAMPLE.chapter - 1;
	const others = translations.filter((t) => t.id !== info.id);
	const same = (t: TranslationInfo) => primary(t.language) === primary(info.language);
	const verses = [info, ...others.filter(same), ...others.filter((t) => !same(t))]
		.flatMap((t) => {
			const v = c.verse(t.id, SAMPLE);
			return v ? [{ t, v }] : [];
		})
		.slice(0, 1 + SAMPLE_OTHERS)
		.map(({ t, v }) => ({
			abbrev: t.abbrev,
			// As the translation names it: "Juan 3:16" in a Spanish one.
			label: `${c.chapterLabel(t.id, index)}:${v.number} (${t.abbrev})`,
			href: verseHref(c.books, t.id, index, v.number),
			language: t.language,
			runs: v.runs
		}));
	const abbrevs = verses.map((v) => v.abbrev);
	const list = abbrevs.length > 1 ? `${abbrevs.slice(0, -1).join(', ')} ${words.and} ${abbrevs.at(-1)}` : abbrevs.join('');

	return {
		heading: words.heading(info.abbrev),
		caption: words.caption,
		columns: words.columns,
		rows,
		versus: versus.map(({ href, label }) => ({ href, label })),
		sample: { heading: words.sample(`${c.chapterLabel(info.id, index)}:${SAMPLE.verse}`, list), verses }
	};
}
