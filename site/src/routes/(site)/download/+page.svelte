<!--
	The download page, for search results and links to /download. Its button, like every download
	button on the site, links straight to the disk image on the latest GitHub release. It says what
	the app is in the words people search with (Bible app, Mac, MacBook, iMac), and only what the
	repository shows of the release it links to. scripts/release-macos.sh builds one universal app for
	macOS 11 and later, README.md lists the built-in translations and most of the features, and
	reading plans are Study › Reading Plans (crates/app/src/pages/plans.rs).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import Actions from '#lib/Actions.svelte';
	import Doc from '#lib/Doc.svelte';
	import DownloadCount from '#lib/DownloadCount.svelte';
	import { ARCH, MIN_MACOS, NAME, REPO_URL, SITE_NAME, VERSION } from '#lib/config.js';
	import { translationPath } from '#lib/read/books.js';
	import { TRANSLATIONS } from '#lib/read/seo/browse.js';
	import Meta from '#lib/read/seo/Meta.svelte';
	import { MAC_APP } from '#lib/read/seo/website.js';

	const path = '/download';
	const title = `Bible App for Mac and MacBook – Free Download | ${SITE_NAME}`;
	const description = `Download ${NAME}, a free Bible app for MacBook, iMac and any Mac with macOS ${MIN_MACOS} or later. The KJV, WEB, BSB and more are built in and work offline.`;
	// The Mac download (v0.2.0) predates the web reader's Spanish translations.
	const macIds = new Set(['kjv', 'web', 'bsb', 'asv', 'ylt', 'dby', 'wbs']);
	const offline = TRANSLATIONS.filter((t) => macIds.has(t.id));
	const online = TRANSLATIONS.filter((t) => !macIds.has(t.id));
	const crumbs = [
		{ name: 'Home', path: '/' },
		{ name: 'Download', path }
	];
</script>

<Meta {title} {description} {path} {crumbs} mainEntity={MAC_APP} type="website" />

{#snippet translations(list: typeof offline)}
	<ul class="translations">
		{#each list as t (t.id)}
			<li><a href={translationPath(t.id)} data-sveltekit-reload>{t.name} ({t.abbrev})</a></li>
		{/each}
	</ul>
{/snippet}

<Doc heading="Download {NAME} for Mac" meta="Free · Version {VERSION}">
	<p class="lede">
		Read and search the Bible offline. The app remembers your place and saves your notes
		on your Mac. No account needed.
	</p>

	<div class="get">
		<Actions />
		<p class="requires">For {ARCH} Macs with macOS {MIN_MACOS} or later<DownloadCount repo={REPO_URL} /></p>
	</div>

	<h2>Choose a translation</h2>
	<p>
		These English translations come with the Mac app. Read them offline or compare them side
		by side. Choose one below to try it in your browser.
	</p>
	{@render translations(offline)}
	<p>You can also read in Spanish in your browser.</p>
	{@render translations(online)}

	<h2>Follow a reading plan</h2>
	<p>
		Open <strong>Study › Reading Plans</strong> to spend a week on the Sermon on the Mount
		or read the Bible in a year. Check off each passage as you go.
	</p>
	<p>
		See how to <a href="{resolve('/(site)')}#features">find and highlight a verse</a>
		or try the <a href="{resolve('/(site)')}#shortcuts">Mac keyboard shortcuts</a>.
	</p>

	<h2>Install {NAME} on your Mac</h2>
	<p>The same download works on a MacBook Air, MacBook Pro, iMac or Mac mini with macOS {MIN_MACOS} or later.</p>
	<ol>
		<li>Open the file you downloaded.</li>
		<li>Drag {NAME} into the Applications folder next to it.</li>
		<li>Open {NAME} from Applications and choose a translation.</li>
	</ol>

	<h2>Check for updates</h2>
	<p>
		{NAME} checks for updates daily. To check now, choose <strong>{NAME} › Check for Updates…</strong>.
		See what's new in the <a href="{REPO_URL}/releases">release notes</a>.
	</p>

	<h2>Read on your phone or tablet</h2>
	<p>
		<a href={resolve('/read')} data-sveltekit-reload>Open the Bible in your browser</a>
		to read for free without installing anything.
	</p>
</Doc>

<style>
	.get {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		margin: 28px 0 8px;
	}

	.get :global(.actions) {
		justify-content: flex-start;
	}

	.get .requires {
		margin: 0;
		font-size: 13px;
		line-height: 20px;
	}

	ul.translations {
		padding: 0;
		list-style: none;
	}

	@media (min-width: 680px) {
		.translations {
			columns: 2;
			column-gap: 24px;
		}

		.translations li {
			margin-top: 0;
			break-inside: avoid;
		}
	}
</style>
