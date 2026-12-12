/**
 * The pages that set two translations side by side. There is one, /compare/kjv-vs-bsb
 * (kjv-vs-bsb.ts). The two translations' pages link to it from their comparison table (compare.ts),
 * and the sitemap of the site's own pages lists it. This module holds only the addresses, so a
 * translation page's scripts don't carry the comparison page's words.
 */
export interface Comparison {
	/** The page's address, from the site's root; its route has the same path under src/routes. */
	path: string;
	/** The two translations' ids, in the order the page and its links name them. */
	pair: [string, string];
}

export const COMPARISONS: Comparison[] = [{ path: '/compare/kjv-vs-bsb', pair: ['kjv', 'bsb'] }];

/** The comparison pages a translation is on. */
export const comparisonsOf = (id: string) => COMPARISONS.filter((p) => p.pair.includes(id));
