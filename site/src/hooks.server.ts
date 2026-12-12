import type { Handle } from '@sveltejs/kit/hooks';
import * as bundled from '#lib/read/bundled.js';
import { core, serveCoreFiles } from '#lib/read/core.js';
import { pageLanguage, type PageLanguage } from '#lib/read/seo/meta.js';

// A verse rendered on request reads the core's files bundled with the server (core.ts).
serveCoreFiles(bundled);

const reader = (path: string) =>
	['/read', '/topics', '/ark-of-the-covenant', '/compare'].some((p) => path === p || path.startsWith(`${p}/`));

/**
 * The language of a translation's pages (seo/meta.ts): "es" on a Spanish translation's own page
 * and on its books', chapters' and verses'. The page's load has already loaded the translation.
 */
async function language(translation: string | undefined): Promise<PageLanguage> {
	if (!translation) return 'en';
	const c = await core();
	return c.bundled.includes(translation) ? pageLanguage(await c.load(translation)) : 'en';
}

/**
 * Reader pages (and the topic, object and comparison pages, set like them) carry the reader's default
 * appearance in the HTML; app.html swaps in the saved one. A translation's pages are in its
 * language.
 */
export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: reader(event.url.pathname)
			? async ({ html }) =>
					html
						.replace(
							'<html lang="en">',
							`<html lang="${await language(event.params.translation)}" data-read data-theme="light" data-accent="ink">`
						)
						.replace('content="#0a0a0b"', 'content="#ffffff"')
			: undefined
	});
