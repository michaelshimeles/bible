import { core } from '#lib/read/core.js';
import { kjvVsWeb } from '#lib/read/seo/kjv-vs-web.js';
import type { PageServerLoad } from './$types';

/**
 * The KJV and the WEB side by side (lib/read/seo/kjv-vs-web.ts): a plain page, no app (see the
 * verse page's +page.ts). The load runs on the server only, so the page's words stay out of the
 * scripts the reader's service worker caches.
 */
export const prerender = true;
export const csr = false;

export const load: PageServerLoad = async () => kjvVsWeb(await core());
