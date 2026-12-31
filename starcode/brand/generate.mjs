// Renders every raster icon in apps/web/public from the SVGs in this folder.
// Run it after an SVG changes: node starcode/brand/generate.mjs
// It draws with an installed Google Chrome, through the Playwright that apps/web depends on.
import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const web = NodePath.resolve(here, "../../apps/web");
const { chromium } = NodeModule.createRequire(NodePath.join(web, "package.json"))("playwright");

const read = (name) => NodeFS.readFileSync(NodePath.join(here, name), "utf8");
const icon = read("icon.svg");
const small = read("icon-small.svg");
// iOS rounds the corners itself and paints transparent ones black.
const square = icon.replace(' rx="116"', "");
if (square === icon) throw new Error("icon.svg no longer has the corner radius to remove.");

const pngs = [
  { file: "favicon-16x16.png", svg: small, size: 16 },
  { file: "favicon-32x32.png", svg: small, size: 32 },
  { file: "apple-touch-icon.png", svg: square, size: 180 },
  { file: "icon-192x192.png", svg: icon, size: 192 },
  { file: "icon-512x512.png", svg: icon, size: 512 },
];
const icoSizes = [16, 32, 48];

/** Packs PNGs into one .ico: a 6 byte header, a 16 byte entry for each image, then the images. */
function packIco(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, index) => {
    const entry = 6 + 16 * index;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(png.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const render = async (svg, size) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    return page.screenshot({ omitBackground: true });
  };
  const write = (file, bytes) => {
    NodeFS.writeFileSync(NodePath.join(web, "public", file), bytes);
    console.log(`${file} (${bytes.length} bytes)`);
  };

  for (const { file, svg, size } of pngs) write(file, await render(svg, size));
  const images = [];
  for (const size of icoSizes) images.push({ size, png: await render(small, size) });
  write("favicon.ico", packIco(images));
} finally {
  await browser.close();
}
