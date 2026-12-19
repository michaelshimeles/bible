<!--
	Links for the chapter being read, which the window otherwise only reaches by keys and menus: the
	trail up to its book and translation, the chapters either side, and the chapter in the other
	translations. They're for screen readers and search engines, so they stay out of sight until one
	has keyboard focus, then show as a bar along the window's foot. The reader follows the chapter
	links itself (ui/follow.ts); the trail goes to the book's and the translation's pages, which an
	imported or a live translation doesn't have. On /read, which names no chapter, `browse` adds links
	to every translation's page, a dozen books' pages, the topics and /compare, from seo/browse.ts. A
	second bar links to each verse's own page, in a translation whose verses have them (seo/pages.ts),
	and a third to the topic pages that list the chapter's verses (topics/index.ts).
-->
<script lang="ts">
	import { getApp } from '../app.svelte';
	import { bookOf, bookPath, chapterName, translationPath, versePath } from '../books';
	import { CHAPTERS } from '../core';
	import { BOOKS_IN, bookLinks, compareLink, topicsLink, translationLinks } from '../seo/browse';
	import { hasVersePages } from '../seo/pages';
	import { follow } from '../ui/follow';
	import type { TopicLink } from '#lib/topics/index.js';

	interface Props {
		browse?: boolean;
		/** The chapter in the address, its verses with pages and its topics, from the server (Shell.svelte). */
		page?: { translation: string; chapter: number; verses: number[]; topics: TopicLink[] };
	}

	let { browse = false, page }: Props = $props();

	const app = getApp();
	const here = $derived(app.here.chapter);
	const id = $derived(app.settings.translation);
	const book = $derived(bookOf(app.books, here));
	const others = $derived(app.translations.filter((t) => !t.imported && t.id !== id));
	const paged = $derived(!app.info(id)?.imported && !app.isLive(id));
	const name = (index: number) => chapterName(app.books, index);
	/** The chapter's verses with pages: the core's count once it has the translation, the page's until
	 *  then, so the server's links and the first render match. */
	const verses = $derived.by(() => {
		const all = app.verses(id, here);
		if (all) return app.core && hasVersePages(app.core.bundled, id) ? all.map((v) => v.number) : [];
		return page && page.translation === id && page.chapter === here ? page.verses : [];
	});
	/** The topics that list the chapter's verses. The reader doesn't have the topics, so these are the
	 *  server's, for the page's own chapter only. */
	const topics = $derived(page && page.translation === id && page.chapter === here ? page.topics : []);
</script>

<nav class="links" aria-label="Chapter navigation">
	<ol class="trail">
		<li><a href="/" data-sveltekit-reload>Home</a></li>
		{#if paged}
			<li><a href={translationPath(id)} data-sveltekit-reload>{app.info(id)?.abbrev ?? id}</a></li>
			<li><a href={bookPath(id, book)} data-sveltekit-reload>{book.name}</a></li>
		{/if}
		<li aria-current="page">{name(here)}</li>
	</ol>
	<ul>
		{#if here > 0}
			<li>
				<a
					class="follow"
					href={app.chapterHref(here - 1)}
					rel="prev"
					use:follow={() => app.dispatch({ type: 'jump', chapter: here - 1 })}>Previous chapter: {name(here - 1)}</a
				>
			</li>
		{/if}
		{#if here < CHAPTERS - 1}
			<li>
				<a
					class="follow"
					href={app.chapterHref(here + 1)}
					rel="next"
					use:follow={() => app.dispatch({ type: 'jump', chapter: here + 1 })}>Next chapter: {name(here + 1)}</a
				>
			</li>
		{/if}
	</ul>
	{#if others.length}
		<p>{name(here)} in other translations:</p>
		<ul>
			{#each others as t (t.id)}
				<li>
					<a
						class="follow"
						href={app.chapterHref(here, t.id)}
						title={t.name}
						use:follow={() => app.dispatch({ type: 'setTranslation', id: t.id })}>{t.abbrev}</a
					>
				</li>
			{/each}
		</ul>
	{/if}
	{#if browse}
		<p>Translations:</p>
		<ul>
			{#each translationLinks as link (link.href)}
				<li><a href={link.href} data-sveltekit-reload>{link.name}</a></li>
			{/each}
		</ul>
		<p>Books in the {BOOKS_IN.abbrev}:</p>
		<ul>
			{#each bookLinks as link (link.href)}
				<li><a href={link.href} data-sveltekit-reload>{link.name}</a></li>
			{/each}
		</ul>
		<ul>
			<li><a href={topicsLink.href} data-sveltekit-reload>{topicsLink.name}</a></li>
			<li><a href={compareLink.href} data-sveltekit-reload>{compareLink.name}</a></li>
		</ul>
	{/if}
</nav>

<!-- Each link shows its number, and its text is the whole reference ("Psalm 117:1") for screen
	readers and search engines. A verse's page is a plain page, so following a link loads it. -->
{#if verses.length}
	<nav class="links" aria-label="Verses in {name(here)}" data-sveltekit-reload>
		<p>Verses in {name(here)}:</p>
		<ul>
			{#each verses as v (v)}
				<li><a href={versePath(app.books, id, here, v)}><span class="unseen">{name(here)}:</span>{v}</a></li>
			{/each}
		</ul>
	</nav>
{/if}

<!-- Each topic's name, and which of the chapter's verses it lists ("Prayer (verse 3)"). -->
{#if topics.length}
	<nav class="links" aria-label="Topics in {name(here)}" data-sveltekit-reload>
		<p>Topics in {name(here)}:</p>
		<ul>
			{#each topics as t (t.href)}
				<li><a href={t.href}>{t.name}</a> ({t.verses})</li>
			{/each}
		</ul>
	</nav>
{/if}

<style>
	/* Out of sight (but read aloud) until a link in it has focus. */
	.links:not(:focus-within) {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	.links:focus-within {
		position: absolute;
		left: 50%;
		bottom: 16px;
		transform: translateX(-50%);
		z-index: 5;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 16px;
		width: max-content;
		max-width: calc(100% - 32px);
		/* The window clips what overflows it: on a short window, scroll the bar to the focused link. */
		max-height: calc(100% - 32px);
		overflow-y: auto;
		padding: 8px 16px;
		border-radius: var(--radius-lg);
		background: var(--raised);
		box-shadow: var(--shadow-popover);
		color: var(--ink-2);
		font: var(--type-ui);
	}

	ol,
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 12px;
	}

	.trail li + li::before {
		content: '›';
		margin-right: 12px;
		color: var(--ink-3);
	}

	a {
		color: var(--accent);
		border-radius: var(--radius-xs);
	}

	.unseen {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
