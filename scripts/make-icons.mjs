// Renders public/icons/icon.svg to the PNG app icons (issue #109). Run after changing the SVG:
//   node scripts/make-icons.mjs
// Uses Playwright's Chromium (npx playwright install chromium once).
import fs from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const dir = path.join(process.cwd(), "public", "icons");
const svg = fs.readFileSync(path.join(dir, "icon.svg"), "utf8");
const sizes = { "icon-192.png": 192, "icon-512.png": 512, "apple-touch-icon.png": 180 };

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size] of Object.entries(sizes)) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: path.join(dir, file), omitBackground: false });
  console.log(`wrote public/icons/${file}`);
}
await browser.close();
