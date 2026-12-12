<!--
	A translation's page (+page.ts): what it is, where to start, its books by testament and how it
	compares with the other translations. Its own layout (@): the reader's is the whole app.
-->
<script lang="ts">
	import Frame from '#lib/read/seo/Frame.svelte';
	import Meta from '#lib/read/seo/Meta.svelte';
	import Runs from '#lib/read/seo/Runs.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Meta {...data.meta} type="website" />

<Frame crumbs={data.meta.crumbs} reader={{ href: data.starts[0].href, label: 'Start reading' }} notice={data.info.copyright}>
	<header class="head">
		<h1>{data.info.name}</h1>
		<p class="meta">
			{data.info.abbrev}{#if data.info.year}&nbsp;· {data.info.year}{/if}{#if data.info.description}&nbsp;· {data.info
					.description}{/if}
		</p>
		<p class="license">{data.info.license}</p>
	</header>

	<section class="about" aria-labelledby="about">
		<h2 id="about">About this translation</h2>
		{#each data.about as paragraph, i (i)}
			<p>{paragraph}</p>
		{/each}
	</section>

	<nav aria-labelledby="start">
		<h2 id="start">Start reading</h2>
		<ul class="starts">
			{#each data.starts as s (s.href)}
				<li><a href={s.href}>{s.label}</a></li>
			{/each}
		</ul>
	</nav>

	{#each data.testaments as t (t.name)}
		<nav aria-label={t.name}>
			<h2>{t.name}</h2>
			<ul class="books">
				{#each t.books as b (b.href)}
					<li>
						<a href={b.href}>{b.name}</a>
						<span class="count">{b.chapters}</span>
					</li>
				{/each}
			</ul>
		</nav>
	{/each}

	<section class="compare" aria-labelledby="compare">
		<h2 id="compare">{data.compare.heading}</h2>
		<div class="table">
			<table>
				<caption>{data.compare.caption}</caption>
				<thead>
					<tr>
						{#each data.compare.columns as column (column)}<th scope="col">{column}</th>{/each}
					</tr>
				</thead>
				<tbody>
					{#each data.compare.rows as r (r.id)}
						<tr class:current={!r.href}>
							<th scope="row">
								{#if r.href}<a class="t" href={r.href}><span class="abbrev">{r.abbrev}</span> <span>{r.name}</span></a
									>{:else}<span class="t"><span class="abbrev">{r.abbrev}</span> <span>{r.name}</span></span>{/if}{#if r.versus}{' '}<a
										class="vs"
										href={r.versus.href}>{r.versus.label}</a
									>{/if}
							</th>
							{#each r.cells as cell, i (i)}<td>{cell}</td>{/each}
						</tr>
					{/each}
				</tbody>
			</table>
		</div>{#each data.compare.versus as v (v.href)}<p class="versus"><a href={v.href}>{v.label}</a></p>{/each}

		<h3>{data.compare.sample.heading}</h3>
		<dl class="sample">
			{#each data.compare.sample.verses as v (v.href)}
				<div>
					<dt><a href={v.href}>{v.label}</a></dt>
					<dd lang={v.language}><Runs runs={v.runs} /></dd>
				</div>
			{/each}
		</dl>
	</section>
</Frame>

<style>
	.head {
		margin-bottom: 40px;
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

	.license {
		margin-top: 4px;
		color: var(--ink-3);
		font: var(--type-small);
	}

	h2 {
		margin-bottom: 16px;
		color: var(--ink-3);
		font: var(--type-label);
		letter-spacing: var(--type-label-tracking);
		text-transform: uppercase;
	}

	.about {
		margin-bottom: 40px;
	}

	.about p {
		font-family: var(--font-reading);
		font-size: 19px;
		line-height: 1.6;
		font-variation-settings: 'opsz' 18;
	}

	.about p + p {
		margin-top: 16px;
	}

	nav + nav,
	nav + .compare {
		margin-top: 40px;
	}

	.starts {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}

	.starts a {
		display: inline-flex;
		align-items: center;
		height: 36px;
		padding: 0 16px;
		border-radius: 18px;
		background: var(--fill);
		font: 500 13px/20px var(--font-ui);
		transition: background-color var(--motion-fast);
	}

	.starts a:hover {
		background: var(--fill-strong);
	}

	.books {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
		gap: 0 24px;
	}

	.books li {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
		padding: 6px 0;
		border-bottom: 1px solid var(--separator);
		font: var(--type-ui);
	}

	.books a:hover,
	.compare a:hover {
		color: var(--accent);
	}

	.count {
		color: var(--ink-3);
		font: var(--type-small);
		font-variant-numeric: tabular-nums;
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
		padding-bottom: 8px;
		color: var(--ink-2);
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

	.current th {
		font-weight: 600;
	}

	/* The abbreviation beside the name, or above it on a phone. */
	.t {
		display: flex;
		gap: 0 8px;
	}

	.abbrev {
		flex: none;
		min-width: 4.5em;
		color: var(--accent);
		font-weight: 600;
	}

	.current .abbrev {
		color: var(--ink);
	}

	/* The page that sets this row's translation beside the page's own (/compare/kjv-vs-bsb). */
	.vs {
		display: inline-block;
		margin-top: 2px;
		color: var(--accent);
		font: var(--type-small);
		font-weight: 600;
	}

	.versus {
		margin-top: 16px;
		font: var(--type-ui-strong);
	}

	.versus a {
		color: var(--accent);
	}

	.versus a:hover,
	.vs:hover {
		text-decoration: underline;
	}

	/* .compare outranks read.css's margin reset, whichever stylesheet comes first. */
	.compare h3 {
		margin: 32px 0 4px;
		font: var(--type-ui-strong);
	}

	.sample > div {
		padding: 14px 0;
		border-bottom: 1px solid var(--separator);
	}

	.sample > div:last-child {
		border-bottom: 0;
	}

	.sample dt {
		margin-bottom: 4px;
		font: var(--type-ui-strong);
	}

	.sample dt a {
		color: var(--accent);
	}

	.sample dd {
		margin: 0;
		font: var(--type-snippet);
		font-size: 17px;
		line-height: 28px;
	}

	@media (max-width: 700px) {
		h1 {
			font-size: 36px;
			line-height: 44px;
		}

		.about p {
			font-size: 17px;
		}

		.t {
			flex-direction: column;
		}

		th,
		td {
			padding-right: 8px;
		}
	}
</style>
