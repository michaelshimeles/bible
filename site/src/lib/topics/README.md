# Bible topic pages: data for `/topics/[slug]`

50 SEO topic pages ("Bible Verses About {Topic}"), with 1,380 verse entries (975 unique references).
Every verse's KJV and BSB text comes from this repo's own data, `data/translations/{kjv,bsb}.bbl`,
read through the site's wasm core. Nothing was typed in by hand.

Written by Marketing against `56e1c91` and checked again against the tree it was added in.

## Files

| File | What it is |
|---|---|
| `topics.json` | The output: an array of 50 topic objects (schema below). |
| `topics.src.mjs` | The hand-written source: slugs, copy (title where it differs, description, intro, related) and reference lists. Edit this, not the JSON. |
| `build.mjs` | Expands the refs, drops any ref missing from the KJV or the BSB, caps each topic at 30, and writes `topics.json`. |
| `validate.mjs` | Checks every verse against the repo data and checks every content rule (see below). Exits 1 on failure. |
| `lib.mjs` | Loads `site/src/lib/read/wasm/bible_bg.wasm` and the two `.bbl` files in Node, from this checkout, and reads `SITE_NAME` from `site/src/lib/config.ts`. |
| `index.ts` | What the site imports: the types, `TOPICS`, the paths and the topics that list a verse, a chapter's verses or a book's. |
| `page.ts` | How a page sets out its verses (by testament, in the Bible's order, a run of verses in one chapter as one passage) and the summary under its heading. |

Rebuild and check, from this folder: `node build.mjs && node validate.mjs`. The site's type check
skips the `.mjs` files (`site/tsconfig.json`).

## Schema

```ts
type Topic = {
  slug: string;          // URL segment: /topics/{slug}, e.g. "gods-love", "new-beginnings"
  topic: string;         // display name, e.g. "God's Love", "the Holy Spirit", "Grief and Loss"
  title: string;         // <title>: "{N} Bible Verses About {topic} (KJV & BSB) | Simply My Bible", N = verses.length (see Titles)
  description: string;   // meta description, at most 155 chars, starts with N
  intro: string;         // 60-100 words of original copy (plain text; may contain straight quotes)
  related: string[];     // 4-6 slugs, all guaranteed to exist in this file, never the page's own slug
  verses: Verse[];       // 20-30 verses, in Marketing's order (the page sorts them: see Page)
};

type Verse = {
  ref: string;           // display label, e.g. "John 3:16", "Psalm 23:4" (singular "Psalm" for display)
  book: string;          // core book name, e.g. "Psalms", "Song of Solomon", "1 Corinthians"
  book_index: number;    // 0-65, same as the core's Book.index / VerseRef.book
  book_slug: string;     // bookSlug(book) from site/src/lib/read/books.ts, e.g. "song-of-solomon"
  chapter: number;       // 1-based
  verse: number;         // 1-based
};
```

The title's last part is the site's name, `SITE_NAME` in `site/src/lib/config.ts`. If that changes,
run `build.mjs` again: the route stops the build on a title that doesn't end in it, or on a title or
description that doesn't start with the number of verses.

## Titles

A title opens with "{N} Bible Verses About {topic}", or with a topic's own `title` in
`topics.src.mjs` where people search in other words: "27 Encouraging Bible Verses", "29 Bible
Verses & Quotes About Death", "27 Bible Verses for Protection". `titleFor` in `lib.mjs` then adds
the translations, as far as they fit in 60 characters: "(KJV & BSB)", else "(KJV)", since searches
add "kjv" and never "bsb", else nothing. Gratitude's title runs past 60 without them.

## Verse text

The file holds references only. The route (`site/src/routes/topics/[slug]/+page.ts`) takes each
verse's text from the core when the page is prerendered, as the verse pages do:

```ts
import { core } from '#lib/read/core.js';
const c = await core();                 // during SSR, this reads ../data/translations/*.bbl from disk (node.ts)
await c.load('kjv'); await c.load('bsb');
const v = { book: verse.book_index, chapter: verse.chapter, verse: verse.verse };
const runs = c.verse('kjv', v)?.runs;   // styled runs: red letters, small caps, italics
```

Joining the runs that aren't verse numbers gives the same string as `c.copyText('kjv', [v], 'plain')`.
The build stops on a reference the core doesn't have in either translation.

## Page

The page doesn't keep the file's order. Under the heading, a summary made from the list alone
(how many verses, from how many books and which testament, the book with the most, the
translations), then the intro, then the verses under Old Testament and New Testament in the
Bible's order. Verses that follow one another in a chapter show as one passage, "Hebrews 10:24–25".

Its JSON-LD has the WebPage and its breadcrumbs, and an ItemList as the WebPage's main entity:
the same verses in the same order, each named by its reference ("Hebrews 10:24") with the address
of its KJV page, which the page links (`verseList` in `page.ts`).

## Links

Each verse links to its verse page in both translations, `/read/{translation}/{book_slug}/{chapter}/{verse}`,
for example `/read/kjv/john/3/16` and `/read/bsb/psalms/23/4`: from the translation's name, or from
the verse's number in a passage. A translation without verse pages (`VERSE_PAGES` in
`site/src/lib/read/seo/meta.ts`) gets the verse's place in its chapter instead,
`/read/{translation}/{book_slug}/{chapter}#v{verse}`. Each reference opens its chapter in the KJV
at the verse, `/read/kjv/hebrews/10#v24`, and a passage's translation names open the chapter at it
in that translation. Every verse page links back to the topics that list its verse, `/topics` lists
every topic, and the topics sitemap (`/sitemaps/topics.xml`) names the index and the 50 pages.

A chapter's page in the KJV, the BSB or the WEB links to each topic that lists one of its verses and
says which, "Prayer (verse 3)". Those three are `TOPIC_LINK_TRANSLATIONS`, the two the topic pages
print and the others with verse pages. The links sit in a bar that stays out of sight until one has keyboard
focus, like the chapter's verse links (`site/src/lib/read/chrome/PageLinks.svelte`).
`topicsInChapter` in `index.ts` gives the list from an index built once, with the verse index. A
chapter no topic lists a verse of gets no bar.

The verse numbers here are the KJV's, so a chapter's page links its topics only where its
translation numbers the chapter's verses as the KJV does. It may leave verses out, as the BSB and the
WEB leave out Luke 17:36. It may not join two verses or number one the KJV doesn't have. That holds
for every chapter of the KJV and the BSB, and for every chapter of the WEB but Romans 14, which ends
with the KJV's Romans 16:25–27 as 14:24–26. So the WEB's Romans 14 links to neither Death, for 14:8,
nor Peace, for 14:19, though it numbers verses 1–23 as the KJV does.

A book's page in the same translations, `/read/kjv/psalms`, lists each topic that lists one of its
verses under "Topics in Psalms", with how many, most first: "Protection (19 verses)".
`topicsInBook` gives the list. It doesn't depend on verse numbers, and `index.test.ts` checks that
the WEB has every verse the topics list under the same number. A book no topic lists a verse of
gets no list.

## What validate.mjs checks

- There are exactly 50 topics, and the slugs are unique and kebab-case.
- Each topic has 20-30 verses, with no duplicate verses inside a topic.
- `title` starts with N equal to `verses.length` and is `titleFor` its opening (see Titles). `description` is at most 155 chars and starts with N.
- No two topics share a title or a description.
- `intro` is 60-100 words.
- `related` has 4-6 entries. Every entry exists, none is the page's own slug, and none repeats.
- `book_index`, `book`, `book_slug` and `ref` all agree with the core's book table and `bookSlug()`.
- Each chapter is within range.
- Each verse is in both the KJV and the BSB, checked two independent ways that must agree:
  `copyText(..., 'plain')` and the reader's rendered verse runs.

Related links don't have to be reciprocal. 52 of the 266 links are one-way, which is fine.
