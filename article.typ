// Page design. convert.js produces the calls to these functions.
#let ink = rgb("#26241f")
#let muted = rgb("#6b665e")
#let accent = rgb("#933d27")
#let rule = rgb("#d9d4ca")
#let tint = rgb("#f7f4ee")

#let latin = "Source Serif 4"
#let han = "Noto Serif SC"
#let sans = "Noto Sans SC"
#let mono = "Source Code Pro"
#let emoji = "Noto Emoji"

#let hues = (
  blue: rgb("#406182"), green: rgb("#49614e"), yellow: rgb("#795d32"),
  red: rgb("#963c34"), purple: rgb("#80546a"), gray: muted,
)
#let kinds = (
  tip: "green", hint: "green", important: "green", success: "green", check: "green", done: "green",
  question: "yellow", help: "yellow", faq: "yellow", warning: "yellow", caution: "yellow", attention: "yellow",
  failure: "red", fail: "red", missing: "red", danger: "red", error: "red", bug: "red",
  example: "purple", quote: "gray", cite: "gray",
)

// Keep a block on one page unless that would leave a large hole.
#let keep(limit: 45%, body) = layout(size => context {
  let height = measure(width: size.width, body).height
  block(width: 100%, breakable: height > limit * page.height, body)
})

#let callout(kind, title, body) = {
  let hue = hues.at(kinds.at(kind, default: "blue"))
  keep(block(
    width: 100%, inset: (x: 12pt, y: 10pt), radius: (right: 3pt),
    fill: hue.lighten(93%), stroke: (left: 2.5pt + hue),
    {
      set text(size: 0.93em)
      set par(justify: false)
      if title != none {
        block(sticky: true, below: 0.8em, text(fill: hue, weight: "bold", title))
      }
      body
    },
  ))
}

#let quoted(body) = block(
  width: 100%, inset: (left: 14pt, y: 2pt), stroke: (left: 2pt + rule), text(fill: muted, body),
)

#let codeblock(lang, source) = keep(block(
  width: 100%, inset: (x: 11pt, y: 9pt), radius: 3pt, fill: tint, stroke: 0.5pt + rule,
  {
    set par(justify: false, leading: 0.6em)
    raw(source, lang: lang, block: true)
  },
))

// ratio is height / width; a picture never takes more than most of a page.
#let picture(file, width, ratio, alt) = layout(size => {
  let widest = calc.min(width.pt(), size.width.pt(), 185mm.pt() / ratio)
  align(center, image(file, width: widest * 1pt, alt: alt))
})
#let icon(file, width, alt) = box(baseline: 15%, image(file, width: width, alt: alt))

#let math-svg(source, width, height, depth, display) = {
  let drawing = image(bytes(source), format: "svg", width: width, height: height)
  if display { block(width: 100%, breakable: false, align(center, drawing)) } else { box(baseline: depth, drawing) }
}

// Tight lists keep nested lists close to their parent line.
#let item(tight, body) = if tight { set par(spacing: 0.9em); set block(spacing: 0.9em); body } else { body }
#let task(done) = box(
  width: 0.8em, height: 0.8em, baseline: 0.08em, radius: 1.5pt, stroke: 0.7pt + muted,
  if done { place(center + horizon, curve(
    stroke: 1pt + accent, curve.move((0pt, 2.6pt)), curve.line((2pt, 4.6pt)), curve.line((5.4pt, 0pt)),
  )) },
) + h(0.45em)

// Shrink a title slightly if it then fits one line. Otherwise even out its lines.
#let headline(size, body) = layout(area => context {
  let set-in(size) = text(size: size, weight: "bold", hyphenate: false, body)
  let natural = measure(set-in(size)).width
  if natural <= area.width { return set-in(size) }
  if natural * 0.8 <= area.width { return set-in(size * (area.width / natural) * 0.995) }
  let height = measure(width: area.width, set-in(size)).height
  let (low, high) = (area.width * 0.5, area.width)
  for _ in range(8) {
    let middle = (low + high) / 2
    if measure(width: middle, set-in(size)).height > height { low = middle } else { high = middle }
  }
  block(width: high, set-in(size))
})

#let article(name: "", author: "", title: "", lang: "en", site: "", date: none, date-text: none, tags: (), url: "", href: "", paper: "a4", body) = {
  let chinese = lang == "zh"
  // Chinese text takes shared punctuation, such as curly quotes, from the Chinese font.
  let serif = if chinese { ((name: latin, covers: "latin-in-cjk"), han, emoji) } else { (latin, han, emoji) }
  let emphasis = if chinese { ((name: latin, covers: "latin-in-cjk"), sans, emoji) } else { (latin, sans, emoji) }
  let code = (mono, sans, emoji)

  set document(title: name, author: author, keywords: tags, date: date)
  set text(font: serif, size: 10.5pt, fill: ink, lang: lang, region: if chinese { "cn" })
  set smartquote(enabled: not chinese)
  set par(justify: true, leading: if chinese { 0.95em } else { 0.78em }, spacing: if chinese { 1.6em } else { 1.35em })
  set page(
    paper: paper, margin: (x: 27mm, top: 27mm, bottom: 28mm), fill: white,
    header: context if counter(page).get().first() > 1 {
      set text(size: 8pt, fill: muted)
      set par(justify: false)
      grid(columns: (1fr, auto), column-gutter: 2em, title, site)
      v(-0.4em)
      line(length: 100%, stroke: 0.4pt + rule)
    },
    footer: context {
      set text(size: 8pt, fill: muted)
      set par(justify: false)
      grid(
        columns: (1fr, auto), column-gutter: 2em,
        link(href, text(fill: muted, url)), [#counter(page).display() / #counter(page).final().first()],
      )
    },
  )

  set heading(numbering: none)
  show heading: it => {
    let size = (17pt, 15pt, 13.2pt, 12pt, 11pt, 10.5pt).at(it.level - 1, default: 10.5pt)
    set text(size: size, weight: "bold")
    set par(justify: false, leading: 0.6em)
    block(above: 21pt, below: 12pt, sticky: true, it.body)
  }
  show link: it => if type(it.dest) == str { text(fill: accent, it) } else { it }
  show emph: set text(font: emphasis)
  show raw: set text(font: code)
  show raw.where(block: false): set text(size: 1.09em, fill: accent)
  show raw.where(block: true): set text(size: 1.06em)
  show strong: set text(weight: "bold")
  // An apostrophe inside a Latin word is not Chinese punctuation.
  show regex("[A-Za-z]’[A-Za-z]"): set text(font: latin)
  set list(indent: 0.4em, body-indent: 0.6em, marker: (text(fill: accent)[•], text(fill: accent)[–]))
  set enum(indent: 0.4em, body-indent: 0.6em)
  set footnote.entry(separator: line(length: 25%, stroke: 0.4pt + rule))
  set table(stroke: (x, y) => (
    top: if y == 0 { 0.9pt + ink }, bottom: if y == 0 { 0.5pt + ink } else { 0.4pt + rule },
  ), inset: (x: 7pt, y: 6pt))
  show table: set par(justify: false)
  show table: set text(size: 0.93em)
  show table.cell.where(y: 0): set text(weight: "bold")

  {
    set par(justify: false, leading: 0.55em)
    block(below: 14pt, text(size: 9pt, fill: accent, weight: "bold", tracking: 0.04em, site))
    block(below: 13pt, headline(if chinese { 21pt } else { 22pt }, title))
    let details = (date-text, tags.map(tag => "#" + tag).join("  ")).filter(part => part != none and part != "")
    if details.len() > 0 {
      set text(size: 9pt, fill: muted, cjk-latin-spacing: none)
      block(below: 13pt, details.join([#h(0.7em)·#h(0.7em)]))
    }
    block(below: 21pt, line(length: 100%, stroke: 0.6pt + rule))
  }

  body
}
