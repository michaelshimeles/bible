// @vitest-environment happy-dom
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Home from '../routes/(site)/+page.svelte';
import DownloadPage from '../routes/(site)/download/+page.svelte';
import { ARCH, DOWNLOAD_URL, MIN_MACOS, NAME, REPO_URL, SITE_NAME, SITE_URL, VERSION } from './config.js';
import Nav from './Nav.svelte';
import { translationPath } from './read/books.js';
import { TRANSLATIONS } from './read/seo/browse.js';
import AboutTab from './read/settings/AboutTab.svelte';

let shown: ReturnType<typeof mount> | undefined;

beforeEach(() => {
	// DownloadCount asks GitHub for the count; the test has no network.
	vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { status: 503 })));
});

afterEach(() => {
	if (shown) unmount(shown);
	shown = undefined;
	document.head.innerHTML = '';
	document.body.innerHTML = '';
	vi.unstubAllGlobals();
});

function show(component: Parameters<typeof mount>[0]) {
	shown = mount(component, { target: document.body });
	flushSync();
}

const norm = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const meta = (key: string) =>
	document.head.querySelector(`meta[name="${key}"], meta[property="${key}"]`)?.getAttribute('content');
/** The text a person reads: the page's body without its scripts and styles. */
function visibleText() {
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('script, style').forEach((e) => e.remove());
	return norm(body.textContent);
}
/** The page's JSON-LD node of this type. */
function node(type: string): Record<string, any> | undefined {
	const scripts = document.head.querySelectorAll('script[type="application/ld+json"]');
	expect(scripts).toHaveLength(1);
	return JSON.parse(scripts[0].textContent ?? '')['@graph'].find((n: { '@type': string }) => n['@type'] === type);
}
const mainLinks = () => [...document.querySelectorAll<HTMLAnchorElement>('main a')];

describe('download links', () => {
	it('the download page is a page, with the disk image behind its button', () => {
		show(DownloadPage);
		expect(document.querySelector('h1')?.textContent).toBe(`Download ${NAME} for Mac`);
		expect(document.body.textContent).toContain(`Version ${VERSION}`);
		expect(document.querySelector<HTMLAnchorElement>('a.download')?.getAttribute('href')).toBe(DOWNLOAD_URL);
		expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE_URL}/download`);
		expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
	});

	it("the nav's Download and the reader's Get the Mac App start the download", () => {
		show(Nav);
		expect(document.querySelector('a.pill.mac')?.getAttribute('href')).toBe(DOWNLOAD_URL);
		unmount(shown!);
		show(AboutTab);
		const get = [...document.querySelectorAll('a')].find((a) => a.textContent?.trim() === 'Get the Mac App');
		expect(get?.getAttribute('href')).toBe(DOWNLOAD_URL);
	});
});

describe('the download page', () => {
	it("says it's a free Bible app for the Mac, MacBook and iMac in its title and description", () => {
		show(DownloadPage);
		const title = document.title;
		expect(title).toBe(`Bible App for Mac and MacBook – Free Download | ${SITE_NAME}`);
		expect(title.length).toBeLessThanOrEqual(65);
		expect(meta('og:title')).toBe(title);
		const description = meta('description')!;
		for (const words of ['free Bible app', 'MacBook', 'iMac', `macOS ${MIN_MACOS} or later`, 'offline']) {
			expect(description).toContain(words);
		}
		expect(description.length).toBeLessThanOrEqual(155);
		expect(meta('og:description')).toBe(description);
	});

	it('lists the Mac translations separately from the Spanish web links', () => {
		show(DownloadPage);
		const lists = [...document.querySelectorAll('main ul.translations')];
		const links = lists.map((list) => [...list.querySelectorAll('a')].map((a) => a.getAttribute('href')));
		expect(links).toEqual([
			['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs'].map(translationPath),
			['rv1909', 'bes'].map(translationPath)
		]);
	});

	it('says which Macs it runs on and links each translation and the features', () => {
		show(DownloadPage);
		const text = visibleText();
		expect(text).toContain(`${ARCH} Macs with macOS ${MIN_MACOS} or later`);
		for (const mac of ['MacBook Air', 'MacBook Pro', 'iMac', 'Mac mini']) expect(text).toContain(mac);
		for (const t of TRANSLATIONS) {
			const link = mainLinks().find((a) => a.getAttribute('href') === translationPath(t.id));
			expect(norm(link?.textContent)).toBe(`${t.name} (${t.abbrev})`);
			// hooks.server.ts sets up the reader's pages on the server.
			expect(link?.hasAttribute('data-sveltekit-reload')).toBe(true);
		}
		const hrefs = mainLinks().map((a) => a.getAttribute('href'));
		expect(hrefs).toContain('/#features');
		expect(hrefs).toContain('/#shortcuts');
	});

	it('describes the Mac app in its JSON-LD as the homepage does, with only what the page shows', () => {
		const homepage = mount(Home, { target: document.body });
		flushSync();
		const home = node('SoftwareApplication');
		unmount(homepage);
		document.head.innerHTML = '';
		document.body.innerHTML = '';
		show(DownloadPage);
		const app = node('SoftwareApplication')!;
		expect(home).toBeDefined();
		expect(app).toEqual(home);
		expect(node('WebPage')?.mainEntity).toEqual({ '@id': app['@id'] });
		expect(norm(document.querySelector('h1')?.textContent)).toContain(app.name);
		expect(norm(document.querySelector('main .lede')?.textContent)).toContain('Read and search the Bible offline.');
		const text = visibleText();
		expect(app.operatingSystem).toBe(`macOS ${MIN_MACOS} or later`);
		expect(text).toContain(app.operatingSystem);
		expect(text).toContain(`Version ${app.softwareVersion}`);
		expect(app.offers).toEqual({ '@type': 'Offer', price: '0', priceCurrency: 'USD' });
		expect(text).toMatch(/\bFree\b/);
		const hrefs = [...document.querySelectorAll('a')].map((a) => a.getAttribute('href'));
		expect(app.downloadUrl).toBe(DOWNLOAD_URL);
		expect(hrefs).toContain(app.downloadUrl);
		expect(app.sameAs).toBe(REPO_URL);
		expect(hrefs).toContain(app.sameAs);
		expect(app).not.toHaveProperty('aggregateRating');
		expect(app).not.toHaveProperty('review');
	});
});
