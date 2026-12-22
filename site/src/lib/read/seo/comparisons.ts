/**
 * The pages that set two translations side by side: /compare/kjv-vs-bsb (kjv-vs-bsb.ts),
 * /compare/asv-vs-kjv (asv-vs-kjv.ts) and /compare/kjv-vs-web (kjv-vs-web.ts), all built from
 * comparison-page.ts. The two translations' pages link to each from their comparison table
 * (compare.ts), and the sitemap of the site's own pages lists it. /compare (compare-hub.ts) lists
 * them all, and /read links to it. This module holds only the addresses, so a translation page's
 * scripts don't carry the comparison page's words.
 */
export interface Comparison {
	/** The page's address, from the site's root; its route has the same path under src/routes. */
	path: string;
	/** The two translations' ids, in the order the page and its links name them. */
	pair: [string, string];
}

/** The page that lists every comparison page and sets all the English translations side by side. */
export const COMPARE_PATH = '/compare';

export const COMPARISONS: Comparison[] = [
	{ path: '/compare/kjv-vs-bsb', pair: ['kjv', 'bsb'] },
	{ path: '/compare/asv-vs-kjv', pair: ['asv', 'kjv'] },
	{ path: '/compare/kjv-vs-web', pair: ['kjv', 'web'] }
];

/** The comparison pages a translation is on. */
export const comparisonsOf = (id: string) => COMPARISONS.filter((p) => p.pair.includes(id));
