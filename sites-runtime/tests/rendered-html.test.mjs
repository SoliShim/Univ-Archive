import assert from "node:assert/strict";
import test from "node:test";

const workerUrl = new URL("../dist/server/index.js", import.meta.url);
workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
const { default: worker } = await import(workerUrl.href);

const context = {
  waitUntil() {},
  passThroughOnException() {},
};

test("serves the static archive shell with deployment metadata and security headers", async () => {
  const response = await worker.fetch(
    new Request("https://preview.example/", {
      headers: { accept: "text/html" },
    }),
    {
      ASSETS: {
        fetch: async (request) => {
          assert.equal(new URL(request.url).pathname, "/index.html");
          return new Response(
            '<!doctype html><meta property="og:image" content="__SITE_ORIGIN__/og.png">',
            { headers: { "content-type": "text/html" } },
          );
        },
      },
    },
    context,
  );

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(
    response.headers.get("permissions-policy"),
    "camera=(), microphone=(), geolocation=()",
  );

  const html = await response.text();
  assert.match(html, /https:\/\/preview\.example\/og\.png/);
  assert.doesNotMatch(html, /__SITE_ORIGIN__/);
});

test("proxies large archive assets only after the local asset binding misses", async () => {
  const originalFetch = globalThis.fetch;
  let upstreamRequest;

  globalThis.fetch = async (input, init) => {
    upstreamRequest = { url: String(input), init };
    return new Response('{"pages":[]}', {
      headers: { "content-type": "application/json" },
    });
  };

  try {
    const response = await worker.fetch(
      new Request("https://preview.example/assets/html/course/manifest.json", {
        headers: { range: "bytes=0-99" },
      }),
      {
        ASSETS: {
          fetch: async () => new Response("Not found", { status: 404 }),
        },
      },
      context,
    );

    assert.equal(response.status, 200);
    assert.equal(await response.text(), '{"pages":[]}');
    assert.equal(
      upstreamRequest.url,
      "https://solishim.github.io/Univ-Archive/assets/html/course/manifest.json",
    );
    assert.equal(upstreamRequest.init.headers.get("range"), "bytes=0-99");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
