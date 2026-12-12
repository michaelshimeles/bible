/**
 * Titles and descriptions in Spanish for a Spanish translation's pages: the RV1909's and the
 * BES's, and any other translation whose language is Spanish (meta.ts `pageLanguage`). They follow
 * how people search in Spanish ("juan 3 reina valera 1909", "reina valera 1909 online"). Every other
 * translation's pages keep meta.ts's English titles and descriptions.
 *
 * They say only what the core says of the translation (its name, abbreviation, year and licence,
 * from crates/core/src/bundled.rs) and what translation.ts says of every translation: all 66
 * books, free online, from eBible.org's text. The pages' own headings and links stay in English,
 * except the comparison at the end of the translation's page (compare.ts).
 */
import type { TranslationInfo } from '../core';
import { BRAND } from './meta';

type Named = Pick<TranslationInfo, 'name' | 'abbrev'>;

/** `Juan 3 – Reina-Valera 1909 (RV1909) | Simply My Bible`. */
export const chapterTitle = (label: string, t: Named) => `${label} – ${t.name} (${t.abbrev})${BRAND}`;

/** `Juan – Reina-Valera 1909 (RV1909) | Simply My Bible`, with the book as the translation names it. */
export const bookTitle = (book: string, t: Named) => `${book} – ${t.name} (${t.abbrev})${BRAND}`;

/**
 * The start of a book's description, before its first chapter's opening words: `Lee el libro de
 * Juan en la versión Reina-Valera 1909: sus 21 capítulos, gratis en línea.` "La versión" keeps a
 * name that starts with its own article ("La Biblia en Español Sencillo") from taking a second.
 */
export const bookDescription = (book: string, chapters: number, t: Named) =>
	`Lee el libro de ${book} en la versión ${t.name}: ${chapters === 1 ? 'su único capítulo' : `sus ${chapters} capítulos`}, gratis en línea.`;

/** `Reina-Valera 1909 (RV1909) – Leer la Biblia en línea gratis | Simply My Bible`. */
export const translationTitle = (t: Named) => `${t.name} (${t.abbrev}) – Leer la Biblia en línea gratis${BRAND}`;

/**
 * `La Biblia en Español Sencillo (BES), edición de 2026: lee gratis en línea los 66 libros de la
 * Biblia en español. Texto de eBible.org, de dominio público.` The year goes when the name
 * already has it (Reina-Valera 1909), and "de dominio público" when the licence isn't that.
 */
export function translationDescription(t: Named & Pick<TranslationInfo, 'year' | 'license'>): string {
	const edition = t.year && !t.name.includes(String(t.year)) ? `, edición de ${t.year}` : '';
	const free = /public domain/i.test(t.license) ? ', de dominio público' : '';
	return `${t.name} (${t.abbrev})${edition}: lee gratis en línea los 66 libros de la Biblia en español. Texto de eBible.org${free}.`;
}
