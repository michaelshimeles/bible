import { core } from '#lib/read/core.js';
import { kjvVsBsb } from '#lib/read/seo/kjv-vs-bsb.js';
import type { PageServerLoad } from './$types';

/**
 * The KJV and the BSB side by side (lib/read/seo/kjv-vs-bsb.ts): a plain page, no app (see the
 * verse page's +page.ts). The load runs on the server only, so the page's words stay out of the
 * scripts the reader's service worker caches.
 */
export const prerender = true;
export const csr = false;

export const load: PageServerLoad = async () => kjvVsBsb(await core());
