// Page design, measured from the garden's light mode (Claude Warm, Ember palette).
// The page scales the website's 18px body text to 10.5pt. px() keeps its proportions.
// convert.js produces the calls to these functions.
#let px(value) = value * 10.5pt / 18

#let ink = rgb("#312f2b")
#let muted = rgb("#55514b")
#let accent = rgb("#933d27")
#let clay = rgb("#764734")
#let border = rgb("#a7a39b")
#let blush = rgb("#eacfc2")
#let umber = rgb("#572f22")
// On white, the surface keeps the same step in brightness as on warm paper.
#let papers = (
  warm: (page: rgb("#e2dfd8"), surface: rgb("#d8d5ce")),
  white: (page: white, surface: rgb("#f4f2ed")),
)
#let palette = state("palette", papers.warm)

#let serif = ("Tinos", "Noto Serif SC")
#let sans = ("Inter", "Noto Sans SC")
#let mono = ("Cousine", "Noto Sans SC")
// Chinese text takes shared punctuation, such as curly quotes, from the Chinese font.
#let stack(fonts, chinese: false) = (
  if chinese { (name: fonts.first(), covers: "latin-in-cjk") } else { fonts.first() },
  ..fonts.slice(1), "Noto Emoji",
)

// Code colors follow the site's .token rules.
#let code-theme = bytes({
  let rule(scope, color) = (
    "<dict><key>scope</key><string>" + scope + "</string><key>settings</key><dict>" +
      "<key>foreground</key><string>" + color.to-hex() + "</string></dict></dict>"
  )
  "<?xml version=\"1.0\" encoding=\"UTF-8\"?><plist version=\"1.0\"><dict><key>settings</key><array>"
  "<dict><key>settings</key><dict><key>foreground</key><string>" + ink.to-hex() + "</string></dict></dict>"
  rule("comment, punctuation", muted)
  rule("string", rgb("#49614e"))
  rule("constant.numeric, constant.language", rgb("#795d32"))
  rule("keyword, storage, entity.name.class, entity.name.type, entity.other.inherited-class", rgb("#80546a"))
  rule("keyword.operator", ink)
  rule("entity.name.function, support.function, variable.function, support.type.property-name", rgb("#406182"))
  rule("entity.name.tag", accent)
  "</array></dict></plist>"
})

// Lucide icons (see LICENSE-lucide), the set the garden draws in the browser.
#let glyphs = (
  pencil: "<path d='M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z'/><path d='m15 5 4 4'/>",
  clipboard: "<rect width='8' height='4' x='8' y='2' rx='1'/><path d='M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'/><path d='M12 11h4'/><path d='M12 16h4'/><path d='M8 11h.01'/><path d='M8 16h.01'/>",
  info: "<circle cx='12' cy='12' r='10'/><path d='M12 16v-4'/><path d='M12 8h.01'/>",
  todo: "<circle cx='12' cy='12' r='10'/><path d='m16 9-5.5 5.5L8 12'/>",
  flame: "<path d='M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4'/>",
  check: "<path d='M20 6 9 17l-5-5'/>",
  help: "<circle cx='12' cy='12' r='10'/><path d='M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5'/><path d='M12 17h.01'/>",
  warning: "<path d='m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3'/><path d='M12 9v4'/><path d='M12 17h.01'/>",
  cross: "<path d='M18 6 6 18'/><path d='m6 6 12 12'/>",
  zap: "<path d='M15.914 4a1.5 1.5 0 0 0-2.474-1.561l-9 9A1.5 1.5 0 0 0 5.5 14h4.002a.5.5 0 0 1 .471.666L8.086 20a1.5 1.5 0 0 0 2.475 1.56l9-9A1.5 1.5 0 0 0 18.5 10h-3.997a.5.5 0 0 1-.472-.667z'/>",
  bug: "<path d='M12 20v-9'/><path d='M14 7a4 4 0 0 1 4 4v3a6 6 0 0 1-12 0v-3a4 4 0 0 1 4-4z'/><path d='M14.12 3.88 16 2'/><path d='M21 21a4 4 0 0 0-3.81-4'/><path d='M21 5a4 4 0 0 1-3.55 3.97'/><path d='M22 13h-4'/><path d='M3 21a4 4 0 0 1 3.81-4'/><path d='M3 5a4 4 0 0 0 3.55 3.97'/><path d='M6 13H2'/><path d='m8 2 1.88 1.88'/><path d='M9 7.13V6a3 3 0 1 1 6 0v1.13'/>",
  list: "<path d='M3 5h.01'/><path d='M3 12h.01'/><path d='M3 19h.01'/><path d='M8 5h13'/><path d='M8 12h13'/><path d='M8 19h13'/>",
  calendar: "<path d='M16 18h6'/><path d='M16 2v3'/><path d='M19 15v6'/><path d='M21 11.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h8.3'/><path d='M3 9h18'/><path d='M8 2v3'/>",
  external: "<path d='M15 3h6v6'/><path d='M10 14 21 3'/><path d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'/>",
)
#let glyph(name, size, color: ink) = image(
  bytes(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='" + color.to-hex() +
      "' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>" + glyphs.at(name) + "</svg>",
  ),
  format: "svg", width: size, height: size,
)

#let kinds = (
  note: "pencil", abstract: "clipboard", summary: "clipboard", tldr: "clipboard", info: "info", todo: "todo",
  tip: "flame", hint: "flame", important: "flame", success: "check", check: "check", done: "check",
  question: "help", help: "help", faq: "help", warning: "warning", caution: "warning", attention: "warning",
  failure: "cross", fail: "cross", missing: "cross", danger: "zap", error: "zap", bug: "bug", example: "list",
  quote: none, cite: none,
)

// A block stays on one page unless that would leave a large hole.
#let limit = 45%

// The site's box-shadow: 0 10px 34px -24px rgba(0, 0, 0, .38), as stacked rectangles.
#let shadow(width, height) = {
  let steps = 14
  let opacity(distance) = 0.38 / (1 + calc.exp(1.7 * distance / px(17)))
  let reach(step) = px(42) - step * px(2.4)
  for step in range(steps) {
    let outset = reach(step) - px(24)
    let alpha = opacity(reach(step)) - if step == 0 { 0 } else { opacity(reach(step - 1)) }
    place(dx: -outset, dy: -outset + px(10), rect(
      width: width + 2 * outset, height: height + 2 * outset, radius: px(16) + calc.max(0pt, outset),
      fill: black.transparentize(100% - alpha * 100%),
    ))
  }
}

#let callout(kind, title, body) = layout(size => context {
  let icon = kinds.at(kind, default: "pencil")
  let chinese = text.lang == "zh"
  let card(..style) = block(
    width: 100%, inset: (left: px(24), right: px(12), top: px(16), bottom: px(25)), radius: px(16), ..style,
    {
      set text(font: stack(sans, chinese: chinese), size: px(16))
      set par(justify: false)
      if title != none {
        block(sticky: true, below: px(20), text(weight: 600, {
          if icon != none { box(baseline: 24%, glyph(icon, px(22))) + h(px(4)) }
          title
        }))
      }
      body
    },
  )
  let height = measure(width: size.width, card()).height
  if height > limit * page.height {
    card(stroke: 0.5pt + border)
  } else {
    block(width: 100%, height: height, breakable: false, below: px(30), {
      shadow(size.width, height)
      place(card(height: height, fill: palette.get().page))
    })
  }
})

#let quoted(body) = block(
  width: 100%, inset: (left: px(24)), stroke: (left: px(2) + accent), text(fill: rgb("#615c4c"), body),
)

#let codeblock(lang, source) = layout(size => context {
  let body = block(
    width: 100%, inset: (x: px(16), y: px(14)), radius: px(12), fill: palette.get().surface, stroke: 0.5pt + border,
    {
      set par(justify: false, leading: 0.95em)
      raw(source, lang: lang, block: true)
    },
  )
  block(breakable: measure(width: size.width, body).height > limit * page.height, body)
})

#let rule = block(above: px(32), below: px(32), line(length: 100%, stroke: px(2) + border))

// Only the outer frame has round corners, as on the site.
#let grid-table(..cells) = context {
  let surface = palette.get().surface
  block(radius: px(12), clip: true, stroke: 0.5pt + border, table(
    stroke: (x, y) => (
      left: if x > 0 { 0.5pt + border }, top: if y > 0 { 0.5pt + border },
    ),
    fill: (x, y) => if y == 0 { surface }, align: left, inset: (x: px(8), y: px(7)), ..cells,
  ))
}

// ratio is height / width; a picture never takes more than most of a page.
#let picture(file, width, ratio, alt) = layout(size => {
  let widest = calc.min(width.pt(), size.width.pt(), 180mm.pt() / ratio)
  align(center, box(radius: px(8), clip: true, image(file, width: widest * 1pt, alt: alt)))
})
#let icon(file, width, alt) = box(baseline: 15%, radius: px(8), clip: true, image(file, width: width, alt: alt))

#let math-svg(source, width, height, depth, display) = {
  let drawing = image(bytes(source), format: "svg", width: width, height: height)
  if display { block(width: 100%, breakable: false, align(center, drawing)) } else { box(baseline: depth, drawing) }
}

// Short code stays in one piece. A highlight, unlike a box, may break across lines.
#let chip(source, body) = context {
  let surface = palette.get().surface
  if source.clusters().len() <= 28 {
    box(fill: surface, radius: px(6), inset: (x: px(5.5)), outset: (y: 0.3em), body)
  } else {
    h(px(5)) + highlight(fill: surface, radius: px(6), extent: px(4.5), top-edge: 0.88em, bottom-edge: -0.3em, body) + h(px(5))
  }
}
#let key(source) = chip(source, text(font: mono, size: 0.875em, source))
#let pill(body) = box(
  fill: blush, stroke: 0.5pt + border, radius: 1em, inset: (x: px(7)), outset: (y: 0.24em),
  text(size: 0.875em, fill: umber, cjk-latin-spacing: none, body),
)

#let anchor(target, color, body) = link(target, text(fill: color, underline(stroke: 0.45pt, offset: 0.14em, body)))
#let internal(target, body) = anchor(target, accent, body)
#let external(target, body) = anchor(target, clay, body) + sym.wj + box(
  inset: (left: 0.12em), glyph("external", 0.7em, color: rgb("#8d8981")),
)

// Tight lists keep nested lists close to their parent line.
#let item(tight, body) = if tight { set par(spacing: 0.95em); set block(spacing: 0.95em); body } else { body }
#let task(done) = box(
  width: px(15), height: px(15), baseline: 0.12em, radius: px(4),
  stroke: 0.5pt + if done { accent } else { muted }, fill: if done { accent },
  if done { align(center + horizon, glyph("check", px(11), color: white)) },
) + h(px(9))

// Shrink a title slightly if it then fits one line. Otherwise even out its lines.
#let headline(size, body) = layout(area => context {
  let set-in(size) = text(size: size, weight: "bold", tracking: -0.015em, hyphenate: false, body)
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

#let article(
  name: "", author: "", title: "", lang: "en", site: "", logo: none, date: none, date-text: none,
  tags: (), url: "", href: "", paper: "a4", background: "warm", body,
) = {
  let chinese = lang == "zh"
  let colors = papers.at(background)
  let brand(size, gap) = grid(
    columns: 2, column-gutter: gap, align: horizon, if logo != none { image(logo, height: size, alt: "") }, site,
  )

  set document(title: name, author: author, keywords: tags, date: date)
  set text(
    font: stack(serif, chinese: chinese), size: 10.5pt, fill: ink, lang: lang, region: if chinese { "cn" },
    // Fixed edges give every line the site's line height of 1.5, whichever font it uses.
    top-edge: 0.7em, bottom-edge: 0em,
  )
  set smartquote(enabled: not chinese)
  set par(justify: true, leading: 0.8em, spacing: 1.65em)
  set page(
    paper: paper, margin: (x: 26mm, top: 27mm, bottom: 27mm), fill: colors.page,
    header: context if counter(page).get().first() > 1 {
      set text(size: 8pt, fill: muted)
      set par(justify: false)
      grid(columns: (1fr, auto), column-gutter: 2em, align: horizon, title, brand(15pt, 3pt))
      v(-0.7em)
      line(length: 100%, stroke: 0.5pt + border)
    },
    footer: context {
      set text(size: 8pt, fill: muted)
      set par(justify: false)
      grid(
        columns: (1fr, auto), column-gutter: 2em,
        link(href, url), [#counter(page).display() / #counter(page).final().first()],
      )
    },
  )
  palette.update(colors)

  show heading: it => {
    let size = (33.3, 26.1, 21.6, 21.4, 19.4, 18).at(it.level - 1, default: 18)
    set text(
      size: px(size), weight: if it.level == 1 { 700 } else { 600 }, tracking: -0.008em,
      fill: if it.level < 4 { ink } else { muted },
    )
    set par(justify: false, leading: 0.55em)
    block(above: px(35), below: px(29), sticky: true, it.body)
  }
  // Chinese fonts have no italics. Browsers slant the characters, so do the same.
  show emph: it => {
    show regex("\p{Han}"): character => box(skew(ax: -11deg, character))
    it
  }
  set strong(delta: 0)
  show strong: set text(weight: 600)
  set raw(theme: code-theme)
  show raw: set text(font: stack(mono))
  show raw.where(block: false): it => chip(it.text, text(size: 1.09em, fill: accent, it))
  show raw.where(block: true): set text(size: 1.05em)
  // An apostrophe inside a Latin word is not Chinese punctuation.
  show regex("[A-Za-z]’[A-Za-z]"): set text(font: serif.first())
  set list(
    indent: px(9), body-indent: px(10), spacing: 0.95em,
    marker: box(height: 0.7em, align(horizon, circle(radius: px(2.6), fill: muted))),
  )
  set enum(indent: px(6), body-indent: px(6), spacing: 0.95em, numbering: n => text(fill: muted)[#n.])
  show footnote: set text(fill: accent)
  set footnote.entry(separator: line(length: 25%, stroke: 0.5pt + border))
  show table: set par(justify: false)
  show table: set text(size: px(16))
  show table.cell.where(y: 0): set text(weight: 600)

  {
    set par(justify: false, leading: 0.5em)
    block(below: px(34), text(size: px(16), fill: muted, brand(px(54), px(9))))
    block(below: px(27), headline(px(33.3), title))
    if tags.len() > 0 {
      block(below: px(26), par(leading: 1em, tags.map(tag => pill("#" + tag)).join(h(px(6)))))
    }
    if date-text != none {
      block(below: px(30), text(size: px(14.4), fill: muted, cjk-latin-spacing: none, {
        box(baseline: 22%, glyph("calendar", px(18), color: muted)) + h(px(4)) + date-text
      }))
    }
  }

  body
}
