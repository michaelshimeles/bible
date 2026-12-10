//! Parsing human-typed references: "jn 3:16", "Rom 8", "1co13:4-7", "ii kings 2", "song 2",
//! "revalation 21" (typo-tolerant), "jude 3" (single-chapter books take a verse).

use crate::books::{BOOK_COUNT, BOOKS, BookId, ChapterIdx, VerseRef};
use crate::model::TranslationMeta;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Reference {
    pub book: BookId,
    pub chapter: u8,
    pub verse: Option<u8>,
    pub verse_end: Option<u8>,
}

impl Reference {
    pub fn chapter_idx(&self) -> ChapterIdx {
        ChapterIdx::new(self.book, self.chapter).unwrap_or(self.book.first_chapter())
    }

    pub fn verse_ref(&self) -> VerseRef {
        VerseRef::new(self.book, self.chapter, self.verse.unwrap_or(1))
    }

    pub fn display(&self) -> String {
        self.display_with(self.book.ref_name())
    }

    /// Formats the reference using the book name from `meta` when its language isn't English.
    pub fn display_in(&self, meta: &TranslationMeta) -> String {
        let name = if meta.names_books() { meta.ref_name(self.book) } else { self.book.ref_name() };
        self.display_with(name)
    }

    fn display_with(&self, book: &str) -> String {
        let mut s = format!("{book} {}", self.chapter);
        if let Some(v) = self.verse {
            s.push_str(&format!(":{v}"));
            if let Some(e) = self.verse_end.filter(|&e| e > v) {
                s.push_str(&format!("–{e}"));
            }
        }
        s
    }
}

/// Formats a contiguous verse range: "John 3:16", "John 3:16–18".
pub fn format_range(from: VerseRef, to: VerseRef) -> String {
    range_label(from, to, BookId::name, BookId::ref_name)
}

/// [`format_range`] with the book named as `meta` names it, when its language isn't English:
/// "Juan 3:16–18".
pub fn format_range_in(meta: &TranslationMeta, from: VerseRef, to: VerseRef) -> String {
    if !meta.names_books() {
        return format_range(from, to);
    }
    range_label(from, to, |b| meta.book_short(b), |b| meta.ref_name(b))
}

fn range_label<'a>(
    from: VerseRef,
    to: VerseRef,
    name: impl Fn(BookId) -> &'a str,
    ref_name: impl Fn(BookId) -> &'a str,
) -> String {
    if from == to || from.book != to.book || from.chapter != to.chapter {
        if from.book == to.book && from.chapter != to.chapter {
            return format!(
                "{} {}:{}–{}:{}",
                name(from.book),
                from.chapter,
                from.verse,
                to.chapter,
                to.verse
            );
        }
        return format!("{} {}:{}", ref_name(from.book), from.chapter, from.verse);
    }
    format!("{} {}:{}–{}", ref_name(from.book), from.chapter, from.verse, to.verse)
}

/// The best single interpretation of `input`, if any.
pub fn parse(input: &str) -> Option<Reference> {
    suggest(input, 1).into_iter().next()
}

/// The book `input` names, when no chapter or verse is typed ("John", "1 John", "1co").
pub fn parse_book(input: &str) -> Option<BookId> {
    let parts = split(input)?;
    if !parts.nums.is_empty() {
        return None;
    }
    book_candidates(&parts.book_key, parts.ordinal).into_iter().next().map(|(b, _)| b)
}

/// Ranked interpretations of `input` (book candidates combined with the typed numbers).
pub fn suggest(input: &str, limit: usize) -> Vec<Reference> {
    BookNames::default().suggest(input, limit)
}

/// The names a translation in another language gives the books ("Juan", "San Mateo", "Hch"),
/// read alongside the English ones while it's the one being read, so "Juan 3:16", "mateo 5" and
/// "hch 2" find John 3:16, Matthew 5 and Acts 2. English translations add none, which leaves every
/// reading exactly as the English canon's.
#[derive(Debug, Clone, Default)]
pub struct BookNames {
    /// Indexed by [`BookId`]; empty when the translation adds no names.
    books: Vec<OwnNames>,
}

/// One book's names, folded as typed keys are ("sanmateo"): lower case, no accents or spaces.
#[derive(Debug, Clone, Default)]
struct OwnNames {
    ordinal: Option<u8>,
    name: String,
    /// The name's later words ("mateo" in "San Mateo"), which can start what's typed too.
    words: Vec<String>,
    abbrev: String,
}

impl BookNames {
    /// The names `meta` gives the books, when its language isn't English
    /// ([`TranslationMeta::names_books`]).
    pub fn of(meta: &TranslationMeta) -> Self {
        if !meta.names_books() {
            return Self::default();
        }
        let books = BookId::all()
            .map(|b| {
                let short = meta.book_short(b);
                let short_lower = short.trim().to_lowercase();
                let (ordinal, rest) = strip_ordinal(&short_lower);
                let bare = fold(rest);
                let name = match ordinal {
                    Some(n) => format!("{n}{bare}"),
                    None => bare,
                };
                let words = short
                    .split(|c: char| c.is_whitespace() || c == '-')
                    .skip(1)
                    .map(fold)
                    .filter(|w| !w.is_empty() && !w.chars().all(|c| c.is_ascii_digit()))
                    .collect();
                let ab_lower = meta.book_abbrev(b).trim().to_lowercase();
                let (ab_ord, ab_rest) = strip_ordinal(&ab_lower);
                let ab_bare = fold(ab_rest);
                let abbrev = match ab_ord {
                    Some(n) => format!("{n}{ab_bare}"),
                    None => ab_bare,
                };
                OwnNames { ordinal, name, words, abbrev }
            })
            .collect();
        Self { books }
    }

    pub fn is_empty(&self) -> bool {
        self.books.is_empty()
    }

    /// [`parse`], reading these names too.
    pub fn parse(&self, input: &str) -> Option<Reference> {
        self.suggest(input, 1).into_iter().next()
    }

    /// [`suggest`], reading these names too.
    pub fn suggest(&self, input: &str, limit: usize) -> Vec<Reference> {
        let Some(parts) = split(input) else { return Vec::new() };
        let mut out = Vec::new();
        for (book, _score) in self.book_candidates(&parts.book_key, parts.ordinal) {
            if let Some(r) = in_book(book, &parts.nums) {
                out.push(r);
                if out.len() >= limit {
                    break;
                }
            }
        }
        out
    }

    /// [`filter_books`], reading these names too.
    pub fn filter_books(&self, input: &str) -> Vec<BookId> {
        let s = input.trim();
        if s.is_empty() {
            return BookId::all().collect();
        }
        match split(s) {
            Some(parts) => {
                self.book_candidates(&parts.book_key, parts.ordinal).into_iter().map(|(b, _)| b).collect()
            }
            None => match s.trim_end_matches('.').parse::<u8>() {
                Ok(n @ 1..=5) => {
                    let digit = char::from(b'0' + n);
                    BookId::all()
                        .filter(|b| {
                            b.name().starts_with(digit)
                                || self.books.get(b.index()).is_some_and(|own| own.name.starts_with(digit))
                        })
                        .collect()
                }
                _ => Vec::new(),
            },
        }
    }

    /// [`book_candidates`], scoring these names too.
    pub fn book_candidates(&self, key: &str, ordinal: Option<u8>) -> Vec<(BookId, i32)> {
        let own = (self.books.len() == BOOK_COUNT).then(|| {
            let key = fold(key);
            let full_key = match ordinal {
                Some(n) => format!("{n}{key}"),
                None => key.clone(),
            };
            (key, full_key)
        });
        candidates(key, ordinal, |book, popularity| match &own {
            Some((key, full_key)) => self.books[book.index()].score(key, full_key, ordinal, popularity),
            None => i32::MIN,
        })
    }
}

impl OwnNames {
    /// Scored as an English name would be, plus one, so that on a tie the translation's own reading
    /// wins: in Spanish "mc" is Marcos (Mark), where the English aliases read Micah.
    fn score(&self, key: &str, full_key: &str, ordinal: Option<u8>, popularity: i32) -> i32 {
        if ordinal.is_some() && ordinal != self.ordinal {
            return i32::MIN;
        }
        let len = |s: &str| s.chars().count() as i32;
        let bare = self.name.trim_start_matches(|c: char| c.is_ascii_digit());
        let abbrev = self.abbrev.trim_start_matches(|c: char| c.is_ascii_digit());
        if key.is_empty() || bare.is_empty() {
            i32::MIN
        } else if self.name == full_key || (!self.abbrev.is_empty() && self.abbrev == full_key) {
            1001
        } else if bare.starts_with(key) {
            901 - (len(bare) - len(key)) + popularity
        } else if self.words.iter().any(|w| w.starts_with(key))
            || (!abbrev.is_empty() && abbrev.starts_with(key))
        {
            801 + popularity
        } else if len(key) >= 2 && is_subsequence(key, bare) && key.chars().next() == bare.chars().next() {
            601 - (len(bare) - len(key)) + popularity
        } else if len(key) >= 4 {
            let head: String = bare.chars().take(key.chars().count()).collect();
            let d = damerau_levenshtein(key, bare).min(damerau_levenshtein(key, &head));
            if d <= 2 { 501 - 60 * d as i32 + popularity } else { i32::MIN }
        } else {
            i32::MIN
        }
    }
}

/// `s` as a typed key: its letters and digits, lower case, accents folded ("1 Reyes" → "1reyes").
fn fold(s: &str) -> String {
    let mut out = String::new();
    for c in s.chars().filter(|c| c.is_alphanumeric()) {
        crate::search::fold_char(c, &mut out);
    }
    out
}

/// The typed chapter and verses (`nums`) read in `book`, if it has that chapter.
fn in_book(book: BookId, nums: &[u32]) -> Option<Reference> {
    match (nums.first(), nums.get(1), nums.get(2)) {
        (None, _, _) => Some(Reference { book, chapter: 1, verse: None, verse_end: None }),
        // Single-chapter books: "jude 3" means verse 3.
        (Some(&n), None, _) if book.chapters() == 1 && n > 1 && n <= 255 => {
            Some(Reference { book, chapter: 1, verse: Some(n as u8), verse_end: None })
        }
        (Some(&c), v, e) if c >= 1 && c <= book.chapters() as u32 => Some(Reference {
            book,
            chapter: c as u8,
            verse: v.and_then(|&v| u8::try_from(v).ok()).filter(|&v| v > 0),
            verse_end: e.and_then(|&e| u8::try_from(e).ok()),
        }),
        _ => None,
    }
}

/// What `input` means read in `book` rather than the book it names: "jo 3" in Job is Job 3. For a
/// type-ahead book filter whose highlight has moved off the best match. `None` when no chapter is
/// typed after the name or `book` has no such chapter.
pub fn parse_in(input: &str, book: BookId) -> Option<Reference> {
    let parts = split(input)?;
    if parts.nums.is_empty() {
        return None;
    }
    in_book(book, &parts.nums)
}

/// The books a type-ahead book filter offers for what's typed, best first: every book in order
/// when nothing is, the books named with an ordinal for a bare "1"–"5", and otherwise the book
/// candidates of a typed reference ("jn", "1co", "song", "revalation"), so the filter and the
/// jump palette read names the same way. Chapter and verse numbers after the name are ignored.
pub fn filter_books(input: &str) -> Vec<BookId> {
    BookNames::default().filter_books(input)
}

struct Parts {
    ordinal: Option<u8>,
    book_key: String,
    nums: Vec<u32>,
}

/// Strips a leading ordinal ("1", "1.", "1st", "first", "i ", "ii ", "iii ", "4", "5")
/// from a lower-cased book name or typed input, when followed by letters.
fn strip_ordinal(s: &str) -> (Option<u8>, &str) {
    for (prefix, n) in [
        ("first ", 1),
        ("second ", 2),
        ("third ", 3),
        ("1st", 1),
        ("2nd", 2),
        ("3rd", 3),
        ("iii ", 3),
        ("ii ", 2),
        ("i ", 1),
        ("iii.", 3),
        ("ii.", 2),
        ("i.", 1),
        ("1", 1),
        ("2", 2),
        ("3", 3),
        ("4", 4),
        ("5", 5),
    ] {
        if let Some(r) = s.strip_prefix(prefix) {
            let after = r.trim_start_matches('.').trim_start();
            // "1" alone or "1 3" is not an ordinal; "1co", "1 cor", "1. mose", "i reyes" are.
            if after.starts_with(|c: char| c.is_alphabetic()) {
                return (Some(n), after);
            }
        }
    }
    (None, s)
}

fn split(input: &str) -> Option<Parts> {
    let s = input.trim().to_lowercase();
    let (ordinal, rest) = strip_ordinal(&s);
    let letters_end = rest.find(|c: char| c.is_ascii_digit()).unwrap_or(rest.len());
    let book_key: String = rest[..letters_end].chars().filter(|c| c.is_alphanumeric()).collect();
    if book_key.is_empty() {
        return None;
    }
    let nums: Vec<u32> = rest[letters_end..]
        .split(|c: char| !c.is_ascii_digit())
        .filter(|p| !p.is_empty())
        .filter_map(|p| p.parse().ok())
        .take(3)
        .collect();
    Some(Parts { ordinal, book_key, nums })
}

fn normalized_name(b: &crate::books::BookInfo) -> String {
    b.name.to_lowercase().chars().filter(|c| c.is_alphanumeric()).collect()
}

/// Book candidates for a typed key, best first.
pub fn book_candidates(key: &str, ordinal: Option<u8>) -> Vec<(BookId, i32)> {
    candidates(key, ordinal, |_, _| i32::MIN)
}

/// Book candidates for a typed key, best first, each book scored by the English canon's names and
/// by `own(book, popularity)`, whichever reads it better.
fn candidates(key: &str, ordinal: Option<u8>, own: impl Fn(BookId, i32) -> i32) -> Vec<(BookId, i32)> {
    let full_key = match ordinal {
        Some(n) => format!("{n}{key}"),
        None => key.to_string(),
    };
    let mut scored: Vec<(BookId, i32)> = Vec::new();
    for (i, info) in BOOKS.iter().enumerate() {
        let book = BookId(i as u8);
        let book_ordinal = info.name.chars().next().and_then(|c| c.to_digit(10)).map(|d| d as u8);
        let popularity = info.chapters.min(40) as i32 / 4 + if book.0 >= 39 { 3 } else { 0 };
        let mut best = i32::MIN;
        if ordinal.is_none() || ordinal == book_ordinal {
            let name = normalized_name(info);
            // Name without its ordinal digit, compared against the typed letters.
            let bare = name.trim_start_matches(|c: char| c.is_ascii_digit());
            if info.aliases.contains(&full_key.as_str()) || name == full_key {
                best = 1000;
            } else if bare.starts_with(key) {
                best = 900 - (bare.len() as i32 - key.len() as i32) + popularity;
            } else if info
                .aliases
                .iter()
                .any(|a| a.trim_start_matches(|c: char| c.is_ascii_digit()).starts_with(key))
            {
                best = 800 + popularity;
            } else if key.len() >= 2 && is_subsequence(key, bare) && bare.starts_with(&key[..1]) {
                best = 600 - (bare.len() as i32 - key.len() as i32) + popularity;
            } else if key.len() >= 4 {
                let d = damerau_levenshtein(key, bare)
                    .min(damerau_levenshtein(key, &bare[..bare.len().min(key.len())]));
                if d <= 2 {
                    best = 500 - 60 * d as i32 + popularity;
                }
            }
        }
        best = best.max(own(book, popularity));
        if best > i32::MIN {
            scored.push((book, best));
        }
    }
    scored.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    scored
}

fn is_subsequence(needle: &str, hay: &str) -> bool {
    let mut it = hay.chars();
    needle.chars().all(|c| it.any(|h| h == c))
}

fn damerau_levenshtein(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let (n, m) = (a.len(), b.len());
    let mut d = vec![vec![0usize; m + 1]; n + 1];
    for (i, row) in d.iter_mut().enumerate() {
        row[0] = i;
    }
    for (j, cell) in d[0].iter_mut().enumerate() {
        *cell = j;
    }
    for i in 1..=n {
        for j in 1..=m {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            d[i][j] = (d[i - 1][j] + 1).min(d[i][j - 1] + 1).min(d[i - 1][j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d[i][j] = d[i][j].min(d[i - 2][j - 2] + 1);
            }
        }
    }
    d[n][m]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(s: &str) -> String {
        parse(s).map(|r| r.display()).unwrap_or_else(|| "-".into())
    }

    #[test]
    fn common_forms() {
        assert_eq!(p("jn 3:16"), "John 3:16");
        assert_eq!(p("John 3.16"), "John 3:16");
        assert_eq!(p("jhn3:16"), "John 3:16");
        assert_eq!(p("Rom 8"), "Romans 8");
        assert_eq!(p("rom"), "Romans 1");
        assert_eq!(p("1co13:4-7"), "1 Corinthians 13:4–7");
        assert_eq!(p("1 cor 13"), "1 Corinthians 13");
        assert_eq!(p("i cor 13"), "1 Corinthians 13");
        assert_eq!(p("II Kings 2"), "2 Kings 2");
        assert_eq!(p("second samuel 7"), "2 Samuel 7");
        assert_eq!(p("3 john"), "3 John 1");
        assert_eq!(p("ps 23"), "Psalm 23");
        assert_eq!(p("psalm 119:105"), "Psalm 119:105");
        assert_eq!(p("song 2"), "Song of Solomon 2");
        assert_eq!(p("Song of Songs 2"), "Song of Solomon 2");
        assert_eq!(p("jude 3"), "Jude 1:3");
        assert_eq!(p("phil 4:13"), "Philippians 4:13");
        assert_eq!(p("phlm"), "Philemon 1");
        assert_eq!(p("mt 5"), "Matthew 5");
        assert_eq!(p("mk 1"), "Mark 1");
        assert_eq!(p("rev 21"), "Revelation 21");
        assert_eq!(p("gen 1:1"), "Genesis 1:1");
        assert_eq!(p("deut 6:4"), "Deuteronomy 6:4");
        assert_eq!(p("ecc 3"), "Ecclesiastes 3");
        assert_eq!(p("eph 2:8-9"), "Ephesians 2:8–9");
    }

    #[test]
    fn fuzzy_forms() {
        assert_eq!(p("revalation 21"), "Revelation 21");
        assert_eq!(p("mathew 5"), "Matthew 5");
        assert_eq!(p("phillipians 4"), "Philippians 4");
        assert_eq!(p("hbr 11"), "Hebrews 11");
        assert_eq!(p("lmnt 3"), "Lamentations 3");
        assert_eq!(p("isiah 53"), "Isaiah 53");
    }

    #[test]
    fn invalid_and_ambiguous() {
        assert_eq!(p(""), "-");
        assert_eq!(p("3:16"), "-");
        assert_eq!(p("xyzzy"), "-");
        // Genesis has 50 chapters; the next candidate that fits wins or nothing.
        assert!(parse("gen 51").is_none_or(|r| r.book != BookId::GENESIS));
        let s = suggest("jo 3", 5);
        assert_eq!(s[0].book.name(), "John");
        assert!(s.len() >= 3);
    }

    #[test]
    fn book_filter() {
        let f = |s: &str| filter_books(s).iter().map(|b| b.name()).collect::<Vec<_>>();
        assert_eq!(filter_books("").len(), 66);
        assert_eq!(filter_books("   ")[0], BookId::GENESIS);
        assert_eq!(f("john")[0], "John");
        assert!(f("john").contains(&"1 John"));
        assert_eq!(f("1 john"), ["1 John"]);
        assert_eq!(f("1co")[0], "1 Corinthians");
        assert_eq!(f("ps")[0], "Psalms");
        assert_eq!(f("song")[0], "Song of Solomon");
        assert_eq!(f("rev")[0], "Revelation");
        assert_eq!(f("revalation")[0], "Revelation");
        assert_eq!(f("Romans 8")[0], "Romans");
        assert_eq!(
            f("2"),
            [
                "2 Samuel",
                "2 Kings",
                "2 Chronicles",
                "2 Corinthians",
                "2 Thessalonians",
                "2 Timothy",
                "2 Peter",
                "2 John"
            ]
        );
        assert!(f("xyzzy").is_empty());
        assert!(f("7").is_empty());
    }

    #[test]
    fn typed_chapter_in_another_book() {
        let job = BookId::all().find(|b| b.name() == "Job").unwrap();
        let jude = BookId::all().find(|b| b.name() == "Jude").unwrap();
        let p = |s: &str, b| parse_in(s, b).map(|r| r.display());
        assert_eq!(p("jo 3", job).as_deref(), Some("Job 3"));
        assert_eq!(p("jo 3:4-6", job).as_deref(), Some("Job 3:4–6"));
        // The book it names reads the same as `parse`.
        assert_eq!(parse_in("jo 3", parse("jo 3").unwrap().book), parse("jo 3"));
        // Single-chapter books take a verse, as `parse` reads them.
        assert_eq!(p("jo 3", jude).as_deref(), Some("Jude 1:3"));
        // No chapter typed, or one the book doesn't have.
        assert_eq!(p("jo", job), None);
        assert_eq!(p("1 john", job), None);
        assert_eq!(p("jo 50", job), None);
    }

    /// Book names the way a Spanish USFM file gives them (`\\h`, `\\toc3`), for a few books.
    fn spanish_meta(language: &str) -> TranslationMeta {
        let mut b = crate::model::TranslationBuilder::new(TranslationMeta {
            language: language.into(),
            ..Default::default()
        });
        for (code, name, abbrev) in [
            ("MAT", "San Mateo", "Mt"),
            ("MRK", "Marcos", "Mc"),
            ("JHN", "Juan", "Jn"),
            ("ACT", "Hechos", "Hch"),
            ("1JN", "1 Juan", "1 Jn"),
            ("EZK", "Ezequiel", "Ez"),
            ("REV", "Apocalipsis", "Ap"),
            ("GEN", "Génesis", "Gn"),
            ("1KI", "1 Reyes", "1 R"),
        ] {
            let book = BookId::from_code(code).unwrap();
            b.set_book_title(book, Some(name), None);
            b.set_book_abbrev(book, abbrev);
        }
        b.finish().meta
    }

    #[test]
    fn a_translations_own_book_names() {
        let names = BookNames::of(&spanish_meta("es"));
        assert!(!names.is_empty());
        let p = |s: &str| names.parse(s).map(|r| r.display()).unwrap_or_else(|| "-".into());
        assert_eq!(p("Juan 3:16"), "John 3:16");
        assert_eq!(p("juan 3"), "John 3");
        assert_eq!(p("1 Juan 4:8"), "1 John 4:8");
        assert_eq!(p("Génesis 1:1"), "Genesis 1:1");
        assert_eq!(p("genesis 1"), "Genesis 1");
        // A later word of the name starts it too: "San Mateo".
        assert_eq!(p("mateo 5:3"), "Matthew 5:3");
        assert_eq!(p("San Mateo 5"), "Matthew 5");
        assert_eq!(p("Hechos 2:38"), "Acts 2:38");
        assert_eq!(p("hch 2"), "Acts 2");
        assert_eq!(p("apocalipsis 21"), "Revelation 21");
        assert_eq!(p("ap 21"), "Revelation 21");
        assert_eq!(p("1 r 18"), "1 Kings 18");
        // Abbreviations the English aliases read as other books.
        assert_eq!(p("mc 1"), "Mark 1");
        assert_eq!(p("ez 37"), "Ezekiel 37");
        assert_eq!(parse("mc 1").unwrap().display(), "Micah 1");
        assert_eq!(parse("ez 7").unwrap().display(), "Ezra 7");
        // Typos, as in English.
        assert_eq!(p("apocalisis 21"), "Revelation 21");
        // English still reads.
        assert_eq!(p("john 3:16"), "John 3:16");
        assert_eq!(p("rev 21"), "Revelation 21");
        assert_eq!(p("jn 3:16"), "John 3:16");
        assert_eq!(names.filter_books("jua")[0].name(), "John");
        assert_eq!(names.filter_books("hechos")[0].name(), "Acts");
        // English alone doesn't read them.
        assert!(parse("hch 2").is_none_or(|r| r.display() != "Acts 2"));
        assert!(parse("apocalipsis 21").is_none_or(|r| r.display() != "Revelation 21"));
    }

    #[test]
    fn english_translations_add_no_names() {
        for lang in ["en", "en-US", ""] {
            let names = BookNames::of(&spanish_meta(lang));
            assert!(names.is_empty(), "{lang:?}");
            for input in ["juan 3", "mc 1", "ez 7", "jn 3:16", "revalation 21", "1co13:4-7", "jo 3", "song 2"]
            {
                assert_eq!(names.suggest(input, 8), suggest(input, 8), "{lang:?} {input}");
                assert_eq!(names.filter_books(input), filter_books(input), "{lang:?} {input}");
            }
        }
    }

    #[cfg(feature = "bundled")]
    #[test]
    fn spanish_bundled_book_names() {
        for id in ["rv1909", "bes"] {
            let names = BookNames::of(&crate::bundled::load(id).unwrap().meta);
            let p = |s: &str| names.parse(s).map(|r| r.display()).unwrap_or_else(|| "-".into());
            assert_eq!(p("Juan 3:16"), "John 3:16", "{id}");
            assert_eq!(p("Mateo 6:33"), "Matthew 6:33", "{id}");
            assert_eq!(p("Éxodo 20"), "Exodus 20", "{id}");
            assert_eq!(p("Salmos 23"), "Psalm 23", "{id}");
            assert_eq!(p("sal 23"), "Psalm 23", "{id}");
            assert_eq!(p("Santiago 1:5"), "James 1:5", "{id}");
            assert_eq!(p("stg 1:5"), "James 1:5", "{id}");
            assert_eq!(p("Hechos 2:38"), "Acts 2:38", "{id}");
            assert_eq!(p("Romanos 8:28"), "Romans 8:28", "{id}");
            assert_eq!(p("1 Corintios 13"), "1 Corinthians 13", "{id}");
            assert_eq!(p("2 cr 7:14"), "2 Chronicles 7:14", "{id}");
            assert_eq!(p("Cantares 2"), "Song of Solomon 2", "{id}");
            assert_eq!(p("Apocalipsis 21"), "Revelation 21", "{id}");
            assert_eq!(p("Jonás 2"), "Jonah 2", "{id}");
            assert_eq!(p("mc 1"), "Mark 1", "{id}");
        }
    }

    #[test]
    fn german_ordinals_and_names() {
        let mut b = crate::model::TranslationBuilder::new(TranslationMeta {
            language: "de".into(),
            ..Default::default()
        });
        for (code, short, abbrev) in [
            ("GEN", "1. Mose", "1Mo"),
            ("EXO", "2. Mose", "2Mo"),
            ("LEV", "3. Mose", "3Mo"),
            ("NUM", "4. Mose", "4Mo"),
            ("DEU", "5. Mose", "5Mo"),
            ("JHN", "Johannes", "Joh"),
            ("REV", "Offenbarung", "Offb"),
        ] {
            let book = BookId::from_code(code).unwrap();
            b.set_book_title(book, Some(short), None);
            b.set_book_abbrev(book, abbrev);
        }
        let names = BookNames::of(&b.finish().meta);
        let p = |s: &str| names.parse(s).map(|r| r.display()).unwrap_or_else(|| "-".into());
        assert_eq!(p("1. Mose 1:1"), "Genesis 1:1");
        assert_eq!(p("1mo 1"), "Genesis 1");
        assert_eq!(p("4. Mose 6:24"), "Numbers 6:24");
        assert_eq!(p("5 mose 6:4"), "Deuteronomy 6:4");
        assert_eq!(p("Joh 3:16"), "John 3:16");
        assert_eq!(p("Offb 21"), "Revelation 21");
        assert!(names.filter_books("4").contains(&BookId::from_code("NUM").unwrap()));
        assert!(names.filter_books("4.").contains(&BookId::from_code("NUM").unwrap()));
        assert!(names.filter_books("5").contains(&BookId::from_code("DEU").unwrap()));

        // Roman-numbered short names (e.g. "I Reyes") match both Roman and Arabic ordinals.
        let mut rb = crate::model::TranslationBuilder::new(TranslationMeta {
            language: "es".into(),
            ..Default::default()
        });
        let kgs1 = BookId::from_code("1KI").unwrap();
        rb.set_book_title(kgs1, Some("I Reyes"), None);
        let rnames = BookNames::of(&rb.finish().meta);
        assert_eq!(rnames.parse("I Reyes 2").unwrap().display(), "1 Kings 2");
        assert_eq!(rnames.parse("1 Reyes 2").unwrap().display(), "1 Kings 2");
    }

    #[test]
    fn range_formatting() {
        let a = VerseRef::new(BookId(42), 3, 16);
        assert_eq!(format_range(a, a), "John 3:16");
        assert_eq!(format_range(a, VerseRef::new(BookId(42), 3, 18)), "John 3:16–18");
        assert_eq!(format_range(a, VerseRef::new(BookId(42), 4, 2)), "John 3:16–4:2");
    }
}
