<!--
	Every English translation and every comparison page (+page.server.ts): a short answer, a link to
	each page that sets two translations side by side, a table of all of them, verses in each,
	questions and answers, and the sources behind them. The questions and answers are the page's
	FAQPage too, from the same data. The markup and styles follow /compare/kjv-vs-web's page.
-->
<script lang="ts">
	import Frame from '#lib/read/seo/Frame.svelte';
	import type { Rich } from '#lib/read/seo/comparison-page.js';
	import Meta from '#lib/read/seo/Meta.svelte';
	import Runs from '#lib/read/seo/Runs.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#snippet rich(words: Rich)}{#each words as w, i (i)}{#if typeof w === 'string'}{w}{:else}<a href={w.href}>{w.text}</a
		>{/if}{/each}{/snippet}

<Meta {...data.meta} />

<Frame crumbs={data.meta.crumbs} reader={{ href: '/read', label: 'Open the reader' }} notice={data.notice}>
	<header class="head">
		<h1>{data.heading}</h1>
		<p class="meta">{data.subheading}</p>
	</header>
	<p class="answer">{@render rich(data.answer)}</p>

	<section aria-labelledby="pages">
		<h2 id="pages">Side-by-side comparisons</h2>
		<ul class="pages">
			{#each data.pages as p (p.href)}
				<li>
					<h3><a href={p.href}>{p.title}</a></h3>
					<p class="names">{p.names}</p>
					<p>{p.summary}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section aria-labelledby="table">
		<h2 id="table">All {data.table.rows.length} at a glance</h2>
		<div class="table">
			<table>
				<caption>{data.table.caption}</caption>
				<thead>
					<tr>
						{#each data.table.columns as col (col)}<th scope="col">{col}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each data.table.rows as r (r.id)}
						<tr>
							<th scope="row"><a href={r.href}>{r.name}</a></th>
							{#each r.cells as cell, i (i)}<td>{cell}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>

	<section aria-labelledby="verses">
		<h2 id="verses">{data.verses.length} verses in all {data.table.rows.length}</h2>
		<ol class="verses">
			{#each data.verses as v (v.label)}
				<li>
					<h3>{v.label}</h3>
					<dl>
						{#each v.texts as t (t.id)}
							<div>
								<dt><a href={t.href} aria-label={t.label}>{t.abbrev}</a></dt>
								<dd><Runs runs={t.runs} /></dd>
							</div>
						{/each}
					</dl>
				</li>
			{/each}
		</ol>
	</section>

	<section aria-labelledby="faq">
		<h2 id="faq">Questions</h2>
		{#each data.faq as f (f.question)}
			<div class="qa">
				<h3>{f.question}</h3>
				<p>{@render rich(f.answer)}</p>
			</div>
		{/each}
	</section>

	<section aria-labelledby="sources">
		<h2 id="sources">Sources</h2>
		<ul class="sources">
			{#each data.sources as s (s.href)}
				<li><a href={s.href}>{s.name}</a>: {s.about}</li>
			{/each}
		</ul>
	</section>
</Frame>

<style>
	.head {
		margin-bottom: 24px;
	}

	h1 {
		font: var(--type-display);
		letter-spacing: var(--type-display-tracking);
		font-variation-settings: 'opsz' 48;
	}

	.meta {
		margin-top: 12px;
		color: var(--ink-2);
		font: var(--type-ui);
	}

	.answer {
		margin-bottom: 40px;
		font-family: var(--font-reading);
		font-size: 19px;
		line-height: 1.6;
		font-variation-settings: 'opsz' 18;
	}

	section + section {
		margin-top: 40px;
	}

	h2 {
		margin-bottom: 16px;
		color: var(--ink-3);
		font: var(--type-label);
		letter-spacing: var(--type-label-tracking);
		text-transform: uppercase;
	}

	a:hover {
		color: var(--accent);
	}

	/* section outranks read.css's margin reset, whichever stylesheet comes first. */
	section h3 {
		margin: 0 0 8px;
		font: var(--type-ui-strong);
	}

	.pages > li {
		padding: 16px 0;
		border-top: 1px solid var(--separator);
		font: var(--type-ui);
		line-height: 1.6;
	}

	.pages > li:first-child {
		border-top: 0;
		padding-top: 4px;
	}

	.pages h3 {
		margin-bottom: 4px;
	}

	.pages h3 a {
		color: var(--accent);
	}

	.pages h3 a:hover {
		text-decoration: underline;
	}

	.names {
		color: var(--ink-2);
	}

	.table {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font: var(--type-ui);
		font-variant-numeric: tabular-nums;
	}

	caption {
		margin-bottom: 8px;
		color: var(--ink-2);
		font: var(--type-small);
		text-align: left;
	}

	th,
	td {
		padding: 8px 12px 8px 0;
		border-bottom: 1px solid var(--separator);
		text-align: left;
		vertical-align: baseline;
	}

	thead th {
		color: var(--ink-2);
		font: var(--type-small);
		font-weight: 600;
	}

	tbody th {
		font-weight: 400;
	}

	tbody th a {
		color: var(--accent);
	}

	tbody th a:hover {
		text-decoration: underline;
	}

	.verses > li {
		padding: 20px 0;
		border-top: 1px solid var(--separator);
	}

	.verses > li:first-child {
		border-top: 0;
		padding-top: 4px;
	}

	/* Each translation's text after its abbreviation, one under the other. */
	.verses dl > div {
		display: grid;
		grid-template-columns: 48px 1fr;
		gap: 12px;
		padding: 6px 0;
	}

	dt a {
		color: var(--ink-3);
		font: var(--type-small);
		font-weight: 600;
		line-height: 30px;
	}

	dt a:hover {
		color: var(--accent);
	}

	dd {
		margin: 0;
		font: var(--type-snippet);
		font-size: 18px;
		line-height: 30px;
	}

	.qa + .qa {
		margin-top: 24px;
	}

	.qa p,
	.sources {
		font: var(--type-ui);
		line-height: 1.6;
	}

	.answer a,
	.qa a,
	.sources a {
		color: var(--accent);
	}

	.answer a:hover,
	.qa a:hover,
	.sources a:hover {
		text-decoration: underline;
	}

	.sources li + li {
		margin-top: 8px;
	}

	@media (max-width: 700px) {
		h1 {
			font-size: 36px;
			line-height: 44px;
		}

		.answer {
			font-size: 17px;
		}

		.verses dl > div {
			grid-template-columns: 1fr;
			gap: 0;
		}

		dd {
			font-size: 17px;
			line-height: 28px;
		}
	}
</style>
