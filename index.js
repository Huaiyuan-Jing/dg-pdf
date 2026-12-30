const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const Image = require("@11ty/eleventy-img");
const { convert, read, str, list, escapeText } = require("./convert.js");
const toolchain = require("./toolchain.js");

// The template's own probe also uses the copy of sharp that eleventy-img loads.
const decodable = file => require(path.resolve("src/helpers/imageFormat.js")).isDecodableImage(file);
const PAPERS = ["a4", "us-letter"];
const BACKGROUNDS = ["warm", "white"];
const MARKER = /<div class="?pdf-export"? data-note="?([\w+/=-]+)"?>\s*<\/div>/;
const DATE_PREFIX = /^(\d{4}-\d{2}-\d{2})(?:[ _T-]\d{4})?\s+(?=\S)/;
const LABELS = { en: "Download PDF", zh: "下载 PDF" };
const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
  'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 2H6a2 2 0 0 0-2 ' +
  '2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v5h6"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>';
const warn = message => console.warn(`[plugins] pdf-export: ${message}`);
const escapeHtml = text => String(text).replace(/[&<>"]/g, char => `&#${char.charCodeAt(0)};`);

// Keep the author's calendar day: "2026-12-29T23:48:24-05:00" is December 29.
function day(value) {
  const text = value instanceof Date ? value.toISOString() : String(value || "");
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})(?!\d)/);
  if (!match || Number.isNaN(Date.parse(match[0]))) return null;
  return match.slice(1).map(Number);
}

const formatDay = ([year, month, date], lang) => new Date(Date.UTC(year, month - 1, date))
  .toLocaleDateString(lang, { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" });

function describe(data, page) {
  const bilingual = data.plugins?.enabled?.includes("bilingual") && data.plugins.settings?.bilingual;
  const tags = data.settings?.dgShowTags === false ? [] : [data.tags || []].flat();
  return {
    title: String(data.title || page.fileSlug),
    created: data["dg-note-properties"]?.created || data.created,
    tags: tags.filter(tag => tag !== "gardenEntry" && tag !== "note").map(String),
    site: data.meta?.siteName || "",
    logo: data.meta?.siteLogoPath || "",
    base: data.meta?.siteBaseUrl || "",
    lang: data.lang || data["dg-note-properties"]?.lang || data.meta?.mainLanguage || "en",
    languages: bilingual ? [bilingual.primaryLanguage, bilingual.secondaryLanguage] : [],
    // The optional dictionary of the Bilingual plugin also names tags.
    dictionary: Object.fromEntries(Object.entries(data.bilingual || {}).map(([code, pack]) => [code, pack?.tags || {}]))
  };
}

/** Split a finished page into the versions a reader can see. */
function versions(html, note) {
  const main = read(html).querySelector("main.content");
  // A canvas has no reading order to typeset.
  if (!main || main.classList.contains("canvas-page")) return [];
  const header = main.childNodes.find(node => node.rawTagName === "header");
  const start = main.querySelector("#bi-start");
  const alt = main.querySelector("#bi-alt");
  const result = [];
  if (alt && start) {
    const lang = note.languages.find(code => code !== start.getAttribute("data-original"));
    if (lang) result.push({ lang, title: alt.getAttribute("data-title") || note.title, root: read(alt.innerHTML), paired: true });
  }
  for (const node of [header, ...main.querySelectorAll("#bi-notice,#bi-toc,#bi-alt,#bi-start,#bi-end,.timestamps")]) node?.remove();
  result.unshift({ lang: start?.getAttribute("data-original") || note.lang, title: note.title, root: main, paired: result.length > 0 });
  return result;
}

module.exports = {
  versions, day,
  setupEleventy(config, { settings = {}, pluginDir = __dirname }) {
    const choose = (key, options) => {
      if (options.includes(settings[key])) return settings[key];
      if (settings[key]) warn(`Unknown ${key} "${settings[key]}"; using ${options[0]}`);
      return options[0];
    };
    const paper = choose("paper", PAPERS);
    const background = choose("background", BACKGROUNDS);
    const template = fs.readFileSync(path.join(pluginDir, "article.typ"), "utf8");
    const cache = toolchain.cacheRoot();
    const root = process.cwd();
    let tools;
    let used;
    let queue;

    config.on("eleventy.before", () => {
      tools = null;
      used = new Set();
      queue = Array.from({ length: Math.max(1, Math.min(4, os.availableParallelism())) }, () => Promise.resolve());
    });

    // Run a few compilers at a time; Vercel's build machine has few cores.
    let next = 0;
    function limited(task) {
      const lane = next++ % queue.length;
      const result = queue[lane].then(task);
      queue[lane] = result.catch(() => {});
      return result;
    }

    async function prepareImages(sources, input) {
      const images = {};
      for (const src of sources) {
        if (images[src] || !src.startsWith("/") || src.startsWith("//")) continue;
        try {
          const file = path.join(root, input, decodeURIComponent(src.split(/[?#]/)[0]));
          if (path.relative(path.join(root, input), file).startsWith("..")) continue;
          const vector = /\.svg$/i.test(file);
          // An undecodable file would reject inside eleventy-img and end the build.
          if (!vector && !(await decodable(file))) throw new Error("missing or not a supported image");
          const metadata = await Image(file, {
            // 1800 px prints at about 290 dpi across the text column.
            widths: vector ? ["auto"] : [1800], formats: vector ? ["svg"] : [/\.jpe?g$/i.test(file) ? "jpeg" : "png"],
            outputDir: path.join(cache, "images"), urlPath: "/", fixOrientation: true,
            sharpJpegOptions: { quality: 85 }
          });
          const [best] = Object.values(metadata)[0];
          used.add(best.outputPath);
          images[src] = {
            file: `/${path.relative(root, best.outputPath).split(path.sep).join("/")}`,
            width: best.width, height: best.height
          };
        } catch (error) {
          warn(`Cannot use image ${src}: ${error.message.split("\n")[0]}`);
        }
      }
      return images;
    }

    async function build(page, note, version, input) {
      const url = new URL(page.url, note.base || "http://localhost").href;
      let { title } = version;
      let date = day(note.created);
      if (settings.stripDatePrefix !== false) {
        title = title.replace(DATE_PREFIX, "");
        // Translated titles lack the prefix, yet share the date of the original.
        date = day(note.title.match(DATE_PREFIX)?.[1]) || date;
      }
      const href = version.paired ? `${url}?lang=${version.lang}` : url;
      const pictures = version.root.querySelectorAll("img").map(img => img.getAttribute("src") || "");
      const images = await prepareImages([note.logo, ...pictures], input);
      const body = convert(version.root, { base: url, images, language: version.paired ? version.lang : null });
      const source = `${template}
#show: article.with(
  name: ${str(title)}, title: [${escapeText(title)}], lang: ${str(version.lang)}, author: ${str(note.site)}, site: [${escapeText(note.site)}],
  date: ${date ? `datetime(year: ${date[0]}, month: ${date[1]}, day: ${date[2]})` : "none"},
  date-text: ${date ? str(formatDay(date, version.lang)) : "none"},
  tags: ${list(note.tags.map(tag => str(note.dictionary[version.lang]?.[tag] || tag)))},
  url: ${str(decodeURI(url))}, href: ${str(href)}, paper: ${str(paper)}, background: ${str(background)},
  logo: ${images[note.logo] ? str(images[note.logo].file) : "none"},
)

${body}
`;
      // The source names images by content hash, so it identifies the whole PDF.
      const key = toolchain.sha256(toolchain.fingerprint + source).slice(0, 24);
      const cached = path.join(cache, "pdf", `${key}.pdf`);
      if (!fs.existsSync(cached)) {
        const typ = path.join(cache, "pdf", `${key}.typ`);
        const partial = path.join(cache, "pdf", `${key}.partial.pdf`);
        fs.mkdirSync(path.dirname(typ), { recursive: true });
        fs.writeFileSync(typ, source);
        await limited(async () => toolchain.compile(await tools, typ, partial));
        fs.renameSync(partial, cached);
        fs.rmSync(typ);
      }
      used.add(cached);
      const slug = page.url.split("/").filter(Boolean).at(-1) || "note";
      const name = `${decodeURIComponent(slug)}.${version.lang}.pdf`;
      fs.copyFileSync(cached, path.join(path.dirname(page.outputPath), name));
      return { lang: version.lang, title, href: `${page.url.replace(/[^/]*$/, "")}${encodeURIComponent(name)}` };
    }

    function links(built) {
      const anchors = built.map(({ lang, title, href }) => {
        const file = `${title.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim()}.pdf`;
        return `<a href="${escapeHtml(href)}" download="${escapeHtml(file)}" type="application/pdf" ` +
          `lang="${lang}" hreflang="${lang}">${ICON}<span>${LABELS[lang] || LABELS.en}</span></a>`;
      });
      // Bilingual keeps <html lang> on the reader's choice. Show that version.
      const rules = built.length > 1 && built.map(({ lang }) =>
        `html:lang(${lang}) .pdf-export a:not([hreflang="${lang}"]){display:none}`).join("");
      return `${rules ? `<style>${rules}</style>` : ""}<div class="pdf-export">${anchors.join("")}</div>`;
    }

    config.addNunjucksFilter("pdfExportNote", function (page) {
      return Buffer.from(JSON.stringify(describe(this.ctx || {}, page))).toString("base64url");
    });

    config.addTransform("pdf-export", async function (content) {
      const marker = typeof content === "string" && content.match(MARKER);
      if (!marker || !(this.page.outputPath || "").endsWith(".html")) return content;
      const built = [];
      try {
        tools ||= toolchain.prepare().catch(error => {
          warn(`PDFs are unavailable in this build: ${error.message}`);
          return null;
        });
        if (!await tools) return content.replace(MARKER, "");
        const note = JSON.parse(Buffer.from(marker[1], "base64url").toString("utf8"));
        fs.mkdirSync(path.dirname(this.page.outputPath), { recursive: true });
        for (const version of versions(content, note)) {
          try {
            built.push(await build(this.page, note, version, config.directories?.input || "src/site"));
          } catch (error) {
            warn(`Cannot typeset ${this.page.inputPath} (${version.lang}): ${error.stderr || error.message}`);
          }
        }
      } catch (error) {
        warn(`Cannot read ${this.page.inputPath}: ${error.message}`);
      }
      return content.replace(MARKER, () => built.length ? links(built) : "");
    });

    // Drop files that belong to older versions of the notes.
    config.on("eleventy.after", () => {
      if (!used.size) return;
      const keep = new Set([...used].map(file => path.resolve(file)));
      for (const name of ["pdf", "images"]) {
        const dir = path.join(cache, name);
        if (!fs.existsSync(dir)) continue;
        for (const file of fs.readdirSync(dir)) {
          if (!keep.has(path.join(dir, file))) fs.rmSync(path.join(dir, file), { force: true });
        }
      }
    });

    config.addGlobalData("pdfExportReady", true);
  }
};
