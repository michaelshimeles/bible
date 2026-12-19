import { core } from '#lib/read/core.js';
import { compareHub } from '#lib/read/seo/compare-hub.js';
import type { PageServerLoad } from './$types';

/**
 * Every English translation and every comparison page (lib/read/seo/compare-hub.ts): a plain page,
 * no app (see the verse page's +page.ts). The load runs on the server only, so the page's words
 * stay out of the scripts the reader's service worker caches.
 */
export const prerender = true;
export const csr = false;

export const load: PageServerLoad = async () => compareHub(await core());
