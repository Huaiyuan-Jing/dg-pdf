const { createHash } = require("node:crypto");
const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { promisify } = require("node:util");
const pins = require("./toolchain.json");

const run = promisify(execFile);
const sha256 = data => createHash("sha256").update(data).digest("hex");

// Vercel keeps .vercel/cache between deployments for every framework preset.
const cacheRoot = () => path.resolve(process.env.VERCEL ? ".vercel/cache" : ".cache", "pdf-export");

async function download({ url, sha256: expected }) {
  let failure;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = Buffer.from(await response.arrayBuffer());
      if (sha256(data) !== expected) throw new Error("checksum mismatch");
      return data;
    } catch (error) {
      failure = error;
    }
  }
  throw new Error(`${path.basename(new URL(url).pathname)}: ${failure.message}`);
}

// Rename into place so that an interrupted build never leaves half a file.
async function installFont(font, dir) {
  const target = path.join(dir, `${font.sha256.slice(0, 12)}-${font.file}`);
  if (fs.existsSync(target)) return;
  const data = await download(font);
  const partial = `${target}.${process.pid}`;
  fs.writeFileSync(partial, data);
  fs.renameSync(partial, target);
}

async function installTypst(root) {
  const build = pins.typst.builds[`${process.platform}-${process.arch}`];
  if (!build) throw new Error(`no Typst build for ${process.platform}-${process.arch}`);
  const binary = process.platform === "win32" ? "typst.exe" : "typst";
  const target = path.join(root, `typst-${build.sha256.slice(0, 12)}`, binary);
  if (fs.existsSync(target)) return target;
  const data = await download(build);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "typst-"));
  try {
    const archive = path.join(tmp, "archive");
    fs.writeFileSync(archive, data);
    const args = ["-xf", archive, "-C", tmp, "--strip-components=1"];
    // GNU tar needs a separate xz program; bsdtar reads the archive itself.
    await run("tar", args).catch(() => run("bsdtar", args));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const partial = `${target}.${process.pid}`;
    fs.copyFileSync(path.join(tmp, binary), partial);
    fs.chmodSync(partial, 0o755);
    fs.renameSync(partial, target);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  return target;
}

async function prepare() {
  const root = cacheRoot();
  const fonts = path.join(root, "fonts");
  fs.mkdirSync(fonts, { recursive: true });
  const [typst] = await Promise.all([installTypst(root), ...pins.fonts.map(font => installFont(font, fonts))]);
  // Only pinned fonts may take part, or two machines could produce different PDFs.
  const wanted = new Set(pins.fonts.map(font => `${font.sha256.slice(0, 12)}-${font.file}`));
  for (const file of fs.readdirSync(fonts)) {
    if (!wanted.has(file)) fs.rmSync(path.join(fonts, file), { force: true });
  }
  return { typst, fonts };
}

const compile = ({ typst, fonts }, source, target) => run(typst, [
  "compile", "--root", process.cwd(), "--font-path", fonts, "--ignore-system-fonts",
  "--creation-timestamp", "0", source, target
], { timeout: 60_000 });

module.exports = { prepare, compile, cacheRoot, sha256, fingerprint: sha256(JSON.stringify(pins)) };
