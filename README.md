# Bible Connections (web) — Douay-Rheims, 73 books

A static web app for exploring Bible cross-references through the Catholic tradition. Pick any verse of the Douay-Rheims Bible (Challoner revision, all 73 books including the deuterocanonicals), see every passage that Catholic commentators tie to it, read the commentators' own words about the link, and explore the whole network on an interactive 3D sphere. Works offline once loaded and installs to a phone home screen. No build step, no server.

## Where the cross-references come from
They are **not** a Protestant crowd-sourced list. Each link comes from a scripture citation inside historical Catholic commentary, anchored to a Douay-Rheims verse:

| Source | Notes |
|---|---|
| Haydock's Catholic Bible Commentary (1859) | all 73 books; carries most of Challoner's annotations |
| Douai Annotations (1609) | the original Rheims-Douai marginal notes |
| Original Douay-Rheims marginal references (1582/1610) | the translators' own cross-references printed beside the verses, from the CC0 transcription [janvier-s/original-douay-rheims](https://github.com/janvier-s/original-douay-rheims); the builder reads it as `commentary/douay-margins.tsv` |
| Aquinas, *Summa Theologica* (Dominican Fathers translation) | verses cited together in one objection, argument or reply are linked ("cited together"); parsed JSON from [Jacob-Gray/summa.json](https://github.com/Jacob-Gray/summa.json) |
| *Catechism of the Council of Trent* (Roman Catechism) | verses quoted together in one paragraph are linked; the text quotes without references, so the verses are found by matching the quoted wording; data from [mborders/romanus](https://github.com/mborders/romanus) |
| Church Fathers and medieval writers | about 17,000 verse-filed excerpts (Augustine, Chrysostom, Jerome, Ambrose, Aquinas's epistle commentaries and others) that cite another passage, from the open [Commentaries-Database](https://github.com/HistoricalChristianFaith/Commentaries-Database); the data uses KJV numbering, so it is realigned to Douay by wording, and authors condemned by a council, Reformation/modern authors and pseudonymous works are left out (`tools/prepare_fathers.py`). Excerpts with no stated source, and Aquinas's commentaries in modern translations, keep their links but are not quoted |
| MacEvilly, *Exposition of the Epistles of St. Paul and of the Catholic Epistles* (1891) | OCR text; the chapter and verse of each note are found by wording, so these links are marked approximate |
| St. Augustine, *Expositions on the Psalms* | the whole work (NPNF translation); references printed in the footnotes are used, the editors' own footnotes are left out |
| St. Gregory the Great, *Morals on the Book of Job* | the whole work (Oxford, 1844-50) |
| St. Robert Bellarmine, *Commentary on the Psalms* (tr. O'Sullivan, 1866) | scan; he mostly names only a chapter, so the verse is found from the words he quotes |
| MacEvilly, *Exposition of the Gospels* (Matthew and Mark 1898, Luke 1887, John) | scans |
| Callan, *The Four Gospels* (1918) | scan |
| Knecht, *A Practical Commentary on Holy Scripture* (1910) | scan; it retells whole stories, so each note is tied to the closest verse of the passage it covers and marked approximate |
| MacRory, *The Gospel of St. John* (Maynooth, 1897) | Project Gutenberg 46337 |
| Traditional Roman Missal | passages read at the same Mass, from Felix Just's [table](https://1981.catholic-resources.org/Lectionary/Roman_Missal.htm) of the 1947 Benzinger Missal; each verse of one reading is linked to the opening verse of the other. Sundays, great feasts, Lent and Ember Days; most saints' feasts are not in the table (`tools/missal.txt`) |
| Aquinas, *Catena Aurea* | the four Gospels |
| Cornelius à Lapide, *Great Commentary* (1908 English) | only the 8 books that exist in English: Mt, Mk, Lk, Jn, 1 Jn, 1–2 Cor, Gal |

A note on verse X that cites passage Y makes a link X ↔ Y; strength is how many times it is cited, and the citing sentence is shown as the reason. About 145,700 link entries (counting both directions) over ~22,800 verses, including all seven deuterocanonical books.

Left out on purpose: Lapide's Old Testament rows (modern summaries, not his English text), and the drb project's copy of Aquinas's Pauline/Job commentaries (modern translation with modern psalm numbering). When a note names only a chapter ("Ps. xxix."), the builder picks the verse in that chapter whose wording best matches the note and marks the link *approximate* (about 3 in 4 right when tested against citations that do name the verse); if no verse stands out, the citation is skipped.

**Limits to know:** the links are extracted by software from old text, so it is a reading aid, not an official list; some OCR noise and the odd mis-parse are possible, and many verses have no outgoing notes. Fewer links than a crowd-sourced list, but each has a Catholic source and a quotation.

## Day and night
Settings has four choices: day, night, by the clock (day from 7:00 to 19:00 on the device's own clock; `DAWN` and `DUSK` in `theme.js`), or match the device, which is the default. The choice is kept in the browser. `theme.js` sets `data-theme` on the page and everything else follows from that.

## Search
`search.js` searches the whole text on the device, with no server. A word also finds its other forms (sharpens, sharpeneth), other spellings (neighbor, neighbour) and other names (Noah, Noe); quotation marks force an exact match. Results are grouped: the phrase, then verses with all its words, then (only if there are neither) the closest verses. A search has its own address, such as `#/search/iron%20sharpens%20iron`.

## Publish on GitHub Pages
1. Create a new public repository on github.com (for example `bible-connections`).
2. Upload everything in this folder to the repository root (drag and drop in the browser works; include the `data` and `icons` folders and the hidden `.nojekyll` file if your system shows it).
3. Repository **Settings > Pages**: Source = *Deploy from a branch*, Branch = `main`, folder = `/ (root)`, Save.
4. After a minute the site is live at `https://YOUR-USERNAME.github.io/bible-connections/`.

All paths are relative, so it works under that sub-path.

## Put it on your iPhone
Open the site in Safari, tap Share, then **Add to Home Screen**.

## Optional Claude analysis
Settings > add your own Anthropic API key. It is stored only in that browser (localStorage) and sent only to api.anthropic.com. On a public site, never enter a key on a device you don't control.

## Updating
After changing app files, bump `VERSION` in `sw.js` so installed copies refresh. (Saved bookmarks from the earlier KJV version don't carry over: verse numbering differs.)

## Data and credits
- Text and commentary files: public-domain Douay-Rheims and commentaries via the [drb](https://github.com/CodeBlue519/drb) project (plus three verses filled from scrollmapper/bible_databases).
- `tools/build_data_catholic.py` regenerates everything in `data/` (see its header for usage); `tools/prepare_books.py` and `tools/prepare_gospels.py` prepare the whole-book commentaries.
- Inspired by biblicalconnections.org and the arc diagram of Chris Harrison and Christoph Römhild.


Commentary excerpts are stored as `data/notes/<book number>.json`, one file per book, and are fetched when you open a connection.

## Design

The interface is a cathedral interior: limestone pages coloured only by glass. The background is a 3D model of a Gothic nave (`tools/nave/nave.c`, a small ray marcher), rendered to the images in `nave/`. The tracery, arcades, cornice, dressed stone and app icon are carved by `tools/nave/carve.py` into `stone/`; the page puts coloured glass behind them. The 73 books fall into five families, each with one of the five colours of Gothic stained glass, and the same colours are used in every view. Each verse has a rose window drawn from its own links (`ROSE` and `roseSVG` in `app.js`), over five lancets, one per family (`lancet`). The type is TeX Gyre Schola (GUST Font License, in `fonts/`), the closest free relative of Century Expanded, in which the Baronius Douay-Rheims is set. A device with Century Expanded installed uses that instead.
