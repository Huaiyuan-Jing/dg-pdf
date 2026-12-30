# PDF Export

Give every note in an [Obsidian Digital Garden](https://github.com/oleeskild/Obsidian-Digital-Garden)
a typeset PDF. The build creates the files with [Typst](https://typst.app), so
readers download the same document in every browser and on every phone. No
print dialog, no JavaScript and no server function is involved.

![Two exported notes, one Chinese and one English](screenshot.png)

## Install

In Digital Garden, choose **Install garden plugin from URL** and paste the
address of this repository. The repository name is `dg-pdf`, but the installed
plugin ID is `pdf-export`.

For manual installation, copy this directory (excluding `.git` and `samples`)
into `src/plugins/pdf-export/` in a plugin-enabled Digital Garden template. Run
`npm run build` from the garden. No npm package needs to be added.

## What readers get

A **Download PDF** link appears below the dates of each note. The PDF has the
garden's logo and name, the title, date, tags, page numbers and the address of
the note. Navigation, graph, backlinks and buttons are left out. Callouts,
including collapsed ones, are printed open. Headings stay with their text. Code
blocks and callouts move to the next page rather than break, unless they are
longer than 45% of a page.

The page looks like the light mode of [the garden it was made
for](https://digitalgarden-one-lemon.vercel.app), whichever color mode the reader
uses. That covers fonts, type sizes, colors, tag pills, links, callouts, quotes,
tables and code. It does not follow your own theme: to change the look, edit the
values at the top of `article.typ`.

With [Bilingual](https://github.com/Huaiyuan-Jing/dg-bilingual) installed, each
translation gets its own PDF, and the link follows the language the reader has
selected. Tag names use the same optional dictionary, `src/site/_data/bilingual.json`.

| Setting | Default | Meaning |
| --- | --- | --- |
| `background` | `warm` | `warm` uses the garden's warm paper color; `white` uses plain white, which suits printing |
| `paper` | `a4` | `a4` or `us-letter` |
| `stripDatePrefix` | `true` | Print “2026-07-07 2253 NixOS for developers” as “NixOS for developers”, dated July 7, 2026 |

PDFs have the warm paper color unless you set `background` to `white`. Everything
else, from fonts to callouts, looks the same in both.

Without a date in the title, the PDF uses the note property `created`, then the
creation date that Digital Garden publishes.

## How it works

The plugin reads the finished HTML of a note, so it sees what other plugins
have rendered. `convert.js` translates it to Typst, `article.typ` holds the page
design, and `toolchain.js` provides the compiler and fonts.

The first build downloads about 61 MB: the Typst compiler and the fonts in
`toolchain.json`. Each file is pinned to a version and verified by SHA-256.
Downloads and finished PDFs are cached in `.vercel/cache/pdf-export` on Vercel
and in `.cache/pdf-export` elsewhere. Only changed notes are typeset again.

If a download or a note fails, the build continues without that link. Check the
build log for `[plugins] pdf-export:` warnings.

## Limits

- Mermaid diagrams are drawn by the browser, so the PDF shows their source.
  Videos and other embeds become links.
- Pictures must be stored in the garden. Pictures from other sites become links.
- Canvas pages get no link. Embedded Excalidraw drawings are not drawn.
- The home page has no link, since it uses a different layout.
- Emoji are printed in black and white.

## Fonts and icons

Tinos, Cousine, Inter, Noto Serif SC, Noto Sans SC and Noto Emoji are licensed
under the [SIL Open Font License 1.1](https://openfontlicense.org), which permits
embedding in documents. PDFs contain only the characters they use. The font
files are not part of this repository. The callout and link icons come from
[Lucide](https://lucide.dev), under the terms in
[LICENSE-lucide](LICENSE-lucide).

## Development

From an upstream template checkout with `npm ci` completed, run:

```sh
node --test src/plugins/pdf-export/tests/build.test.cjs
npm run build
```

The unit tests replace the compiler, so they need no network. After a design
change, build the garden and look at the PDFs: a Chinese note, an English note,
one with pictures, and one with code, tables and math.

MIT licensed. See [LICENSE](LICENSE).
