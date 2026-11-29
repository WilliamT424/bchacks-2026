// @vitest-environment node
// Runs public/sw.js against a fake network and cache. Nothing here touches the real network.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const ORIGIN = "https://scanner.test";
const SOURCE = readFileSync(resolve(__dirname, "../../../public/sw.js"), "utf8");

const FILES: Record<string, string> = {
  "/reference": '<link href="/_next/static/css/a.css"><script src="/_next/static/chunks/b.js"></script>P0420',
  "/_next/static/css/a.css": "@font-face{src:url(../media/f.woff2)}",
  "/_next/static/chunks/b.js": "b",
  "/_next/static/media/f.woff2": "font",
};

type Listener = (event: Record<string, unknown>) => void;

function startWorker(files = FILES) {
  const listeners: Record<string, Listener> = {};
  const saved = new Map<string, Response>();
  const network = { up: true };
  const path = (input: string | { url: string }) => new URL(typeof input === "string" ? input : input.url, ORIGIN).pathname;
  const match = async (input: string | { url: string }) => saved.get(path(input))?.clone();
  const cache = { match, put: async (input: string, response: Response) => void saved.set(path(input), response) };

  runInNewContext(SOURCE, {
    URL,
    Response,
    caches: { open: async () => cache, match, keys: async () => [], delete: async () => true },
    fetch: async (input: string | { url: string }) => {
      if (!network.up) throw new TypeError("offline");
      const body = files[path(input)];
      return new Response(body ?? "missing", { status: body === undefined ? 404 : 200 });
    },
    self: {
      location: { origin: ORIGIN },
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
      addEventListener: (name: string, listener: Listener) => (listeners[name] = listener),
    },
  });

  const install = () => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (promise: Promise<unknown>) => (done = promise) });
    return done;
  };

  /** What the worker answers with, or undefined when it leaves the request to the browser. */
  const request = (url: string, options: { mode?: string; method?: string } = {}) => {
    let answer: Promise<Response> | undefined;
    listeners.fetch({
      request: { url: new URL(url, ORIGIN).href, method: options.method ?? "GET", mode: options.mode ?? "cors" },
      respondWith: (response: Promise<Response>) => (answer = response),
      waitUntil: () => {},
    });
    return answer;
  };

  return { install, request, saved, network };
}

describe("service worker", () => {
  it("saves the reference page with its scripts, styles and fonts, and nothing else", async () => {
    const worker = startWorker();
    await worker.install();
    expect([...worker.saved.keys()].sort()).toEqual(Object.keys(FILES).sort());
  });

  it("opens the saved reference and its files without a connection", async () => {
    const worker = startWorker();
    await worker.install();
    worker.network.up = false;

    const page = await worker.request("/reference", { mode: "navigate" });
    expect(page?.status).toBe(200);
    expect(await page?.text()).toContain("P0420");
    expect(await (await worker.request("/_next/static/chunks/b.js"))?.text()).toBe("b");
  });

  it("says other pages need a connection instead of showing a saved one", async () => {
    const worker = startWorker();
    await worker.install();
    worker.network.up = false;

    const page = await worker.request("/appraisal/abc/findings", { mode: "navigate" });
    expect(page?.status).toBe(503);
    const text = await page!.text();
    expect(text).toContain("needs a connection");
    expect(text).not.toContain("P0420");
  });

  it("never answers for the API, writes or other sites", async () => {
    const worker = startWorker();
    await worker.install();
    expect(worker.request("/api/recalls?make=VW")).toBeUndefined();
    expect(worker.request("/api/appraisals", { method: "POST" })).toBeUndefined();
    expect(worker.request("https://example.com/_next/static/x.js")).toBeUndefined();
  });

  it("uses the network while there is one", async () => {
    const files = { ...FILES };
    const worker = startWorker(files);
    await worker.install();
    files["/reference"] = "newer";
    expect(await (await worker.request("/reference", { mode: "navigate" }))?.text()).toBe("newer");
  });

  it("does not install a copy with a file missing", async () => {
    const files = { ...FILES };
    delete files["/_next/static/chunks/b.js"];
    const worker = startWorker(files);
    await expect(worker.install()).rejects.toThrow("404");
    expect(worker.saved.has("/reference")).toBe(false);
  });
});
