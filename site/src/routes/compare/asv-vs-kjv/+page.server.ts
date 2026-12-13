import { core } from '#lib/read/core.js';
import { asvVsKjv } from '#lib/read/seo/asv-vs-kjv.js';
import type { PageServerLoad } from './$types';

/**
 * The ASV and the KJV side by side (lib/read/seo/asv-vs-kjv.ts): a plain page, no app (see the
 * verse page's +page.ts). The load runs on the server only, so the page's words stay out of the
 * scripts the reader's service worker caches.
 */
export const prerender = true;
export const csr = false;

export const load: PageServerLoad = async () => asvVsKjv(await core());
