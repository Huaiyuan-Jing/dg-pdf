const { parse, NodeType } = require("node-html-parser");

const BLOCKS = new Set(["p", "div", "section", "article", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol",
  "blockquote", "pre", "table", "hr", "figure", "details", "summary", "dl", "nav", "main", "header", "footer"]);
const SKIP = new Set(["script", "style", "template", "button", "input", "nav", "noscript", "link", "meta"]);
const MEDIA = new Set(["iframe", "video", "audio", "embed", "object"]);
const ALIGN = { left: "left", center: "center", right: "right" };

// JSON strings are valid Typst strings except for \uXXXX, \b and \f.
const str = value => `"${String(value).replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
  .replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"`;
const pt = value => `${+value.toFixed(3)}pt`;
const em = value => `${+value.toFixed(4)}em`;
const list = values => `(${values.map(value => `${value},`).join(" ")})`;
// Quotes stay unescaped for typographic quotes. Everything else is literal.
const escapeText = text => text.replace(/([A-Za-z])'(?=[A-Za-z])/g, "$1’").replace(/[\\#$*_`<>@[\]~=+\-/.:]/g, "\\$&").replace(/\u00a0/g, "~");

const tag = node => node.rawTagName?.toLowerCase() || "";
const read = html => parse(html, { comment: false, blockTextElements: { script: true, style: true } });

function safeUrl(href, base) {
  try {
    const url = new URL(href, base);
    return ["http:", "https:", "mailto:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Translate the rendered HTML of one note into a Typst document body.
 * `images` maps an <img src> to { file, width, height } in CSS pixels.
 */
function convert(html, { base, images = {}, language = null }) {
  const root = typeof html === "string" ? read(html) : html;
  const ids = new Set(root.querySelectorAll("[id]").map(node => node.id));
  const labels = new Set();
  const notes = new Set();

  // Obsidian and markdown-it leave line feeds behind <br>; browsers ignore them.
  const tidy = markup => markup
    .replace(/[ \n]*(#linebreak\(\);)[ \n]*/g, "$1")
    .replace(/^(?:\s|#linebreak\(\);)+|(?:\s|#linebreak\(\);)+$/g, "");

  function label(node) {
    if (!node.id || labels.has(node.id)) return "";
    labels.add(node.id);
    return ` #label(${str(`id-${node.id}`)})`;
  }

  function image(node, linked) {
    const alt = str(node.getAttribute("alt") || "");
    const src = node.getAttribute("src") || "";
    const info = images[src];
    if (!info) {
      const url = safeUrl(src, base);
      const name = escapeText(node.getAttribute("alt") || src);
      return url && !linked ? `#external(${str(url)})[${name}];` : name;
    }
    const wanted = parseFloat(node.getAttribute("width")) || info.width;
    const ratio = info.height / info.width;
    // The page scales the site's 18px text to 10.5pt, and its pictures alike.
    const width = wanted * 10.5 / 18;
    if (wanted > 200 || wanted * ratio > 80) {
      return `#picture(${str(info.file)}, ${pt(width)}, ${+ratio.toFixed(5)}, ${alt});`;
    }
    return `#icon(${str(info.file)}, ${pt(width)}, ${alt});`;
  }

  function math(node) {
    const svg = node.querySelector("svg");
    const box = svg?.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number);
    if (!box || box.length !== 4 || box.some(Number.isNaN) || !box[2] || !box[3]) return escapeText(node.text);
    // MathJax draws 1000 units per em with the baseline at y = 0.
    let source = svg.toString().replace(/currentColor/g, "#312f2b")
      // Its hairline outline prints as bold in viewers with a minimum line width.
      .replace(/stroke-width: ?3;?/g, "stroke-width: 0;");
    if (!/^<svg[^>]*\sxmlns=/.test(source)) source = source.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
    const display = node.getAttribute("display") === "true";
    return `#math-svg(${str(source)}, ${em(box[2] / 1000)}, ${em(box[3] / 1000)}, ` +
      `${em((box[1] + box[3]) / 1000)}, ${display});`;
  }

  function footnote(id) {
    const item = root.querySelectorAll("li.footnote-item").find(node => node.id === id);
    if (!item) return null;
    const name = str(`note-${id}`);
    if (notes.has(id)) return `#footnote(label(${name}));`;
    notes.add(id);
    return `#footnote[${blocks(item)}]#label(${name});`;
  }

  function anchor(node) {
    const href = node.getAttribute("href");
    if (node.classList.contains("footnote-backref")) return "";
    const body = inline(node, true);
    if (node.classList.contains("tag")) return `#pill[${body.trim()}];`;
    if (!href || !body.trim()) return body;
    if (href.startsWith("#")) {
      let id = href.slice(1);
      try { id = decodeURIComponent(id); } catch {}
      // A heading may follow the link, so test the ids of the whole note.
      if (ids.has(id) && root.querySelectorAll("h1,h2,h3,h4,h5,h6").some(h => h.id === id)) {
        return `#internal(label(${str(`id-${id}`)}))[${body}];`;
      }
    }
    // Dead wikilinks point to the site's 404 page. Keep only their text.
    if (node.classList.contains("is-unresolved")) return body;
    const url = safeUrl(href, base);
    if (!url) return body;
    const target = new URL(url);
    const local = target.origin === new URL(base).origin;
    if (local && language) target.searchParams.set("lang", language);
    // A linked picture needs neither an underline nor the external-link sign.
    const call = node.querySelector("img") ? "link" : local ? "internal" : "external";
    return `#${call}(${str(target.href)})[${body}];`;
  }

  function inlineNode(node, linked) {
    if (node.nodeType === NodeType.TEXT_NODE) return escapeText(node.text.replace(/[ \t\r\n\f]+/g, " "));
    if (node.nodeType !== NodeType.ELEMENT_NODE) return "";
    const name = tag(node);
    const wrap = call => {
      const body = inline(node, linked);
      return body.trim() ? `#${call}[${body}];` : body;
    };
    switch (name) {
      case "br": return "#linebreak();";
      case "strong": case "b": return wrap("strong");
      case "em": case "i": case "cite": case "dfn": return wrap("emph");
      case "del": case "s": case "strike": return wrap("strike");
      case "u": case "ins": return wrap("underline");
      case "sub": return wrap("sub");
      case "mark": return wrap("highlight(fill: blush)");
      case "kbd": return `#key(${str(node.text)});`;
      case "code": case "samp": case "tt": return `#raw(${str(node.text)});`;
      case "sup": {
        const link = node.classList.contains("footnote-ref") && node.querySelector("a");
        return (link && footnote(link.getAttribute("href")?.slice(1))) || wrap("super");
      }
      case "a": return anchor(node);
      case "img": return image(node, linked);
      case "picture": {
        const img = node.querySelector("img");
        return img ? image(img, linked) : "";
      }
      case "mjx-container": return math(node);
      case "svg": return "";
      case "input": return node.getAttribute("type") === "checkbox" ? `#task(${node.hasAttribute("checked")});` : "";
    }
    if (MEDIA.has(name)) {
      const src = node.getAttribute("src") || node.querySelector("source")?.getAttribute("src") || node.getAttribute("data");
      const url = src && safeUrl(src, base);
      return url ? `#external(${str(url)})[${escapeText(decodeURI(url))}];` : "";
    }
    if (SKIP.has(name) || node.hasAttribute("hidden")) return "";
    if (BLOCKS.has(name)) return `\n\n${block(node)}\n\n`;
    return inline(node, linked);
  }
  function inline(node, linked = false) {
    return node.childNodes.map(child => inlineNode(child, linked)).join("");
  }

  function items(node) {
    const entries = node.childNodes.filter(child => tag(child) === "li");
    const loose = entries.some(li => li.childNodes.some(child => tag(child) === "p"));
    return [`tight: ${!loose}`, ...entries.map(li => `item(${!loose})[${blocks(li) || "~"}]`)];
  }

  function table(node) {
    const rows = node.querySelectorAll("tr").filter(row => row.closest("table") === node);
    const cells = rows.map(row => row.childNodes.filter(cell => ["td", "th"].includes(tag(cell))));
    const span = (cell, key) => Math.max(1, parseInt(cell.getAttribute(key), 10) || 1);
    const columns = Math.max(0, ...cells.map(row => row.reduce((sum, cell) => sum + span(cell, "colspan"), 0)));
    if (!columns) return "";
    const render = row => row.map(cell => {
      const align = cell.getAttribute("style")?.match(/text-align:\s*(\w+)/)?.[1] || cell.getAttribute("align");
      const options = [`colspan: ${span(cell, "colspan")}`, `rowspan: ${span(cell, "rowspan")}`];
      if (ALIGN[align]) options.push(`align: ${ALIGN[align]}`);
      return `table.cell(${options.join(", ")})[${blocks(cell)}]`;
    });
    const headed = cells[0].length && cells[0].every(cell => tag(cell) === "th" && span(cell, "rowspan") === 1);
    const parts = cells.map((row, index) => {
      const cellsOut = render(row).join(", ");
      return index === 0 && headed ? `table.header(${cellsOut})` : cellsOut;
    }).filter(Boolean);
    return `#grid-table(columns: ${columns}, ${parts.join(", ")})`;
  }

  function callout(node) {
    const title = node.querySelector(".callout-title-inner");
    const content = node.childNodes.find(child => child.classList?.contains("callout-content"));
    const heading = title && tidy(inline(title));
    return `#callout(${str(node.getAttribute("data-callout") || "note")}, ${heading ? `[${heading}]` : "none"})` +
      `[${content ? blocks(content) : ""}]`;
  }

  function block(node) {
    const name = tag(node);
    if (SKIP.has(name) || node.hasAttribute("hidden")) return "";
    if (node.classList.contains("callout")) return callout(node);
    if (node.classList.contains("footnotes")) return "";
    if (/^h[1-6]$/.test(name)) {
      const body = tidy(inline(node));
      return body && `#heading(level: ${name[1]})[${body}]${label(node)}`;
    }
    switch (name) {
      case "p": return tidy(inline(node));
      case "ul": {
        const body = items(node);
        const tasks = node.childNodes.some(li => li.classList?.contains("task-list-item"));
        return body.length > 1 ? `#list(${tasks ? "marker: none, " : ""}${body.join(", ")})` : "";
      }
      case "ol": {
        const start = parseInt(node.getAttribute("start"), 10);
        const body = items(node);
        return body.length > 1 ? `#enum(${start >= 0 ? `start: ${start}, ` : ""}${body.join(", ")})` : "";
      }
      case "blockquote": return `#quoted[${blocks(node)}]`;
      case "pre": {
        const code = node.querySelector("code") || node;
        const lang = code.getAttribute("class")?.match(/language-([\w+#.-]+)/)?.[1];
        const source = code.text.replace(/\n+$/, "");
        return `#codeblock(${lang ? str(lang) : "none"}, ${str(source)})`;
      }
      case "table": return table(node);
      case "hr": return node.classList.contains("footnotes-sep") ? "" : "#rule";
      case "summary": return `#strong[${tidy(inline(node))}]`;
    }
    return blocks(node);
  }

  // Mixed content is common: bare text in <li>, or a list after text.
  function blocks(node) {
    const out = [];
    let run = "";
    const flush = () => {
      const text = tidy(run);
      if (text) out.push(text);
      run = "";
    };
    for (const child of node.childNodes) {
      if (BLOCKS.has(tag(child))) {
        flush();
        const body = block(child);
        if (body) out.push(body);
      } else {
        run += inlineNode(child, false);
      }
    }
    flush();
    return out.join("\n\n");
  }

  return blocks(root);
}

module.exports = { convert, read, str, list, escapeText };
