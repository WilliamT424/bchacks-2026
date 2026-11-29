// Offline support (issue #171). It saves one thing for use without a connection: the /reference page and the
// files it needs. API answers, appraisals and reports are never saved, so nothing old can pass as current.
const CACHE = "reference-v1";
const PAGE = "/reference";

// Our own build files named in a page or stylesheet. Their names change with their content.
function assetsIn(text, base) {
  const found = new Set();
  for (const [, path] of text.matchAll(/(\/_next\/static\/[^"'\\\s)<>]+)/g)) found.add(path);
  // Stylesheets name their fonts relative to themselves.
  for (const [, path] of text.matchAll(/url\(\s*["']?(\.\.?\/[^"')]+)/g)) found.add(new URL(path, base).pathname);
  return [...found];
}

async function saveAsset(cache, path) {
  if (await cache.match(path)) return;
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  const css = path.endsWith(".css") ? await response.clone().text() : "";
  await cache.put(path, response);
  await Promise.all(assetsIn(css, new URL(path, self.location.origin)).map((next) => saveAsset(cache, next)));
}

// The page goes in last, so the saved copy never names a file that isn't saved.
async function saveReference(response) {
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  await Promise.all(assetsIn(html, new URL(PAGE, self.location.origin)).map((path) => saveAsset(cache, path)));
  await cache.put(PAGE, response);
}

async function fetchReference() {
  const response = await fetch(PAGE, { cache: "no-store" });
  if (!response.ok) throw new Error(`${PAGE}: ${response.status}`);
  await saveReference(response);
}

// Shown in place of any other page. It keeps the address, so "Try again" opens what was asked for.
function offlinePage() {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="dark">
<title>Offline</title>
<style>body{font:17px/1.4 system-ui,sans-serif;margin:0;padding:32px 20px}a{display:block;padding:12px 0}</style></head>
<body><main><h1>Can't reach the server</h1>
<p>This page needs a connection. Scans, saved appraisals and reports are not available offline.</p>
<a href="">Try again</a><a href="${PAGE}">Open the fault code reference saved on this phone</a></main></body></html>`;
  return new Response(html, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

async function navigate(event, url) {
  const isReference = url.pathname === PAGE;
  try {
    const response = await fetch(event.request);
    // A newer build of the page replaces the saved one.
    if (isReference && response.ok) event.waitUntil(saveReference(response.clone()).catch(() => {}));
    return response;
  } catch {
    return (isReference && (await caches.match(PAGE))) || offlinePage();
  }
}

async function asset(request) {
  return (await caches.match(request)) || fetch(request);
}

self.addEventListener("install", (event) => {
  event.waitUntil(fetchReference().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") event.respondWith(navigate(event, url));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(asset(request));
  // Everything else, /api included, goes to the network as if there were no worker.
});
