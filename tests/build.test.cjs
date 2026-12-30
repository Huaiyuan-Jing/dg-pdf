const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const plugin = require("../index.js");
const toolchain = require("../toolchain.js");
const { convert } = require("../convert.js");
const manifest = require("../garden-plugin.json");

const base = "https://garden.example/a/";
const typst = (html, options) => convert(html, { base, ...options });

function garden(t, { overrides = {}, prepare, compile } = {}) {
  const previous = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "garden-"));
  process.chdir(tmp);
  const sources = [], warnings = [];
  t.mock.method(console, "warn", message => warnings.push(message));
  t.mock.method(toolchain, "prepare", prepare || (async () => ({})));
  t.mock.method(toolchain, "compile", compile || (async (tools, source, target) => {
    sources.push(fs.readFileSync(source, "utf8"));
    fs.writeFileSync(target, "%PDF");
  }));
  t.after(() => {
    process.chdir(previous);
    fs.rmSync(tmp, { recursive: true });
  });
  const events = {}, filters = {}, globals = {};
  let transform;
  const settings = Object.fromEntries(manifest.settings.map(s => [s.key, s.default]));
  plugin.setupEleventy({
    directories: { input: "./src/site/" },
    on: (key, cb) => events[key] = cb,
    addNunjucksFilter: (key, cb) => filters[key] = cb,
    addTransform: (key, cb) => transform = cb,
    addGlobalData: (key, value) => globals[key] = value,
  }, { settings: { ...settings, ...overrides } });
  events["eleventy.before"]();
  const data = {
    title: "2026-07-07 2253 Notes", created: "2026-12-16T23:29:44-05:00", tags: ["linux", "note", "gardenEntry"],
    meta: { siteName: "Garden", siteBaseUrl: "https://garden.example/", mainLanguage: "en" },
    bilingual: { zh: { tags: { linux: "系统" } } },
    plugins: { enabled: ["bilingual"], settings: { bilingual: { primaryLanguage: "en", secondaryLanguage: "zh" } } },
  };
  const page = { url: "/a/", fileSlug: "a", inputPath: "a.md", outputPath: "dist/a/index.html" };
  return {
    globals, sources, warnings, after: events["eleventy.after"],
    render: (body, extra = {}) => {
      const marker = `<div class="pdf-export" data-note="${filters.pdfExportNote.call({ ctx: { ...data, ...extra } }, page)}"></div>`;
      return transform.call({ page }, `<main class="content"><header><h1>x</h1>${marker}</header>${body}</main>`);
    },
  };
}

const pair = '<div id="bi-notice" hidden></div><template id="bi-toc"><nav>toc</nav></template>' +
  '<template id="bi-alt" data-title="笔记"><p>译文</p></template>' +
  '<span hidden id="bi-start" data-original="en"></span><p>Original</p><span hidden id="bi-end"></span>';

test("each language of a pair gets its own document, title and link", async t => {
  const g = garden(t);
  const html = await g.render(pair);
  assert.equal(g.globals.pdfExportReady, true);
  assert.deepEqual(fs.readdirSync("dist/a").sort(), ["a.en.pdf", "a.zh.pdf"]);
  assert.match(html, /href="\/a\/a\.zh\.pdf" download="笔记\.pdf"/);
  assert.match(html, /href="\/a\/a\.en\.pdf" download="Notes\.pdf"/);
  assert.match(html, /html:lang\(zh\) \.pdf-export a:not\(\[hreflang="zh"\]\)\{display:none\}/);
  assert.doesNotMatch(html, /data-note/);
  const [en, zh] = g.sources.sort((a, b) => b.includes("Original") - a.includes("Original"));
  assert.ok(!en.includes("译文") && !zh.includes("Original") && !zh.includes("[toc]"));
  assert.ok(en.includes('date-text: "July 7, 2026"') && zh.includes('date-text: "2026年7月7日"'));
  assert.ok(en.includes('tags: ("linux",)') && zh.includes('tags: ("系统",)'));
  assert.ok(zh.includes('url: "https://garden.example/a/", href: "https://garden.example/a/?lang=zh"'));
});

test("notes without a translation or without Bilingual get one unconditional link", async t => {
  const g = garden(t);
  const html = await g.render("<p>正文</p>", { plugins: { enabled: [] }, lang: "zh", title: null });
  assert.equal(html.match(/<a /g).length, 1);
  assert.match(html, /hreflang="zh"/);
  assert.doesNotMatch(html, /<style>/);
  assert.ok(g.sources[0].includes('name: "a"') && g.sources[0].includes('date-text: "2026年12月16日"'));
});

test("unchanged notes are not typeset again and stale files are dropped", async t => {
  const g = garden(t);
  await g.render("<p>One</p>");
  await g.render("<p>One</p>");
  assert.equal(g.sources.length, 1);
  fs.writeFileSync(".cache/pdf-export/pdf/stale.pdf", "");
  g.after();
  assert.equal(fs.readdirSync(".cache/pdf-export/pdf").length, 1);
});

test("a failed download or compilation removes the link and keeps the page", async t => {
  await t.test("download", async t => {
    const g = garden(t, { prepare: async () => { throw new Error("offline"); } });
    const html = await g.render("<p>One</p>");
    assert.ok(html.includes("<p>One</p>") && !html.includes("pdf-export"));
    await g.render("<p>Two</p>");
    assert.equal(g.warnings.length, 1);
    assert.match(g.warnings[0], /unavailable.*offline/);
  });
  await t.test("one language", async t => {
    const g = garden(t, { compile: async (tools, source, target) => {
      if (fs.readFileSync(source, "utf8").includes("译文")) throw new Error("bad");
      fs.writeFileSync(target, "%PDF");
    } });
    const html = await g.render(pair);
    assert.ok(html.includes("a.en.pdf") && !html.includes("a.zh.pdf") && !html.includes("<style>"));
  });
});

test("note text never becomes Typst code", () => {
  assert.equal(typst("<p>#read(&quot;x&quot;) $a$ *b* [c] \\ // d</p>"),
    '\\#read("x") \\$a\\$ \\*b\\* \\[c\\] \\\\ \\/\\/ d');
  assert.equal(typst('<p><code>a"\\b</code>(x)</p>'), '#raw("a\\"\\\\b");(x)');
  assert.equal(typst('<p><a href="javascript:alert(1)">x</a></p>'), "x");
  assert.equal(typst("<p>isn't</p>"), "isn’t");
});

test("links, footnotes, callouts and code", () => {
  assert.equal(typst('<p><a href="/b/#c">b</a></p>', { language: "zh" }),
    '#internal("https://garden.example/b/?lang=zh#c")[b];');
  assert.equal(typst('<p><a href="https://x.example/">x</a></p>', { language: "zh" }), '#external("https://x.example/")[x];');
  assert.equal(typst('<p><a href="https://x.example/"><img src="/i.png"></a></p>',
    { images: { "/i.png": { file: "/i.png", width: 90, height: 30 } } }), '#link("https://x.example/")[#icon("/i.png", 52.5pt, "");];');
  assert.equal(typst('<p>a <a class="tag" data-content="#x">#x</a></p>'), 'a #pill[\\#x];');
  assert.equal(typst('<p><a class="internal-link is-unresolved" href="/404">gone</a></p>'), "gone");
  assert.equal(typst('<p>a<sup class="footnote-ref"><a href="#fn1">[1]</a></sup></p><hr class="footnotes-sep">' +
    '<section class="footnotes"><ol><li id="fn1" class="footnote-item"><p>note <a href="#fnref1" class="footnote-backref">↩</a></p></li></ol></section>'),
    'a#footnote[note]#label("note-fn1");');
  assert.equal(typst('<div class="callout is-collapsed" data-callout="tip"><div class="callout-title"><div class="callout-title-inner"> T<br></div></div>' +
    '<div class="callout-content"><p>B<br>\nC</p></div></div>'), '#callout("tip", [T])[B#linebreak();C]');
  assert.equal(typst('<pre class="language-nix"><code class="language-nix">a &lt; 1\n  b\n</code></pre>'), '#codeblock("nix", "a < 1\\n  b")');
});

test("large pictures stand alone, badges stay in the line, unknown ones become links", () => {
  const images = { "/big.jpg": { file: "/i/big.jpg", width: 1000, height: 500 }, "/cc.png": { file: "/i/cc.png", width: 88, height: 31 } };
  assert.equal(typst('<p><img src="/big.jpg" alt="b">Text</p>', { images }), '#picture("/i/big.jpg", 583.333pt, 0.5, "b");Text');
  assert.equal(typst('<p><img src="/cc.png" alt="cc"></p>', { images }), '#icon("/i/cc.png", 51.333pt, "cc");');
  assert.equal(typst('<p><img src="/no.png" alt="no"></p>'), '#external("https://garden.example/no.png")[no];');
});

test("an unknown background falls back to the garden's", async t => {
  const g = garden(t, { overrides: { background: "pink", paper: "us-letter" } });
  await g.render("<p>One</p>");
  assert.ok(g.sources[0].includes('paper: "us-letter", background: "warm"'));
  assert.deepEqual(g.warnings, ['[plugins] pdf-export: Unknown background "pink"; using warm']);
});

test("dates keep the author's calendar day", () => {
  assert.deepEqual(plugin.day("2026-12-29T23:48:24-05:00"), [2026, 12, 29]);
  assert.equal(plugin.day("soon"), null);
  assert.equal(plugin.day(undefined), null);
});

test("canvas pages get no document", () => {
  assert.deepEqual(plugin.versions('<main class="content canvas-page"><p>x</p></main>', { lang: "en", languages: [] }), []);
});
