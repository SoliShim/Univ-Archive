import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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

test("ships a persistent top-right light and dark theme switcher", async () => {
  const [archiveScript, bootstrapScript, stylesheet, index, guide] = await Promise.all([
    readFile(new URL("../dist/client/js/archive.js", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/js/theme-bootstrap.js", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/styles.css", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/index.html", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/project-guide/index.html", import.meta.url), "utf8"),
  ]);

  assert.match(archiveScript, /class="theme-switcher"/);
  assert.match(archiveScript, /localStorage\.setItem\(THEME_KEY, nextTheme\)/);
  assert.match(bootstrapScript, /solisArchiveTheme/);
  assert.match(archiveScript, /tools\.append\(themeButton\)/);
  assert.match(stylesheet, /\.theme-switcher\s*\{[^}]*position:\s*static/);
  assert.doesNotMatch(stylesheet, /\.theme-switcher\s*\{[^}]*position:\s*fixed/);
  assert.match(stylesheet, /html\[data-theme="light"\]/);
  assert.match(index, /theme-bootstrap\.js\?v=20260716-emoji-fix/);
  assert.match(guide, /data-theme-toggle/);
});

test("keeps course emoji outside the gradient text mask", async () => {
  const [archiveScript, stylesheet] = await Promise.all([
    readFile(new URL("../dist/client/js/archive.js", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/styles.css", import.meta.url), "utf8"),
  ]);

  assert.match(archiveScript, /renderPageTitle\(course\.title, getCourseEmoji\(course\)\)/);
  assert.match(archiveScript, /class="course-title-emoji"/);
  assert.match(archiveScript, /class="course-title-text"/);
  assert.doesNotMatch(archiveScript, /pageTitle\.textContent = courseDisplayTitle/);
  assert.match(stylesheet, /h1\.is-course-title\s*\{[\s\S]*?background:\s*none/);
  assert.match(stylesheet, /\.course-title-emoji\s*\{[\s\S]*?-webkit-text-fill-color:\s*initial/);
  assert.match(stylesheet, /\.course-title-text\s*\{[\s\S]*?-webkit-text-fill-color:\s*transparent/);
});

test("stages the filterable academic record dashboard", async () => {
  const [page, script, stylesheet, metadata, archiveScript] = await Promise.all([
    readFile(new URL("../dist/client/academic-record.html", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/js/academic-record.js", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/academic-record.css", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/data/academic-records.json", import.meta.url), "utf8"),
    readFile(new URL("../dist/client/js/archive.js", import.meta.url), "utf8"),
  ]);

  assert.match(page, /id="gpa-chart"/);
  assert.match(page, /data-sort="semesterOrder"/);
  assert.match(page, /id="record-mobile-list"/);
  assert.match(page, /id="record-source-note"/);
  assert.match(page, /개설 정보/);
  assert.match(script, /data\/academic-records\.json/);
  assert.match(script, /renderCreditStackChart/);
  assert.match(script, /renderOffering/);
  assert.match(stylesheet, /html\[data-theme="light"\]|var\(--surface\)/);
  const records = JSON.parse(metadata);
  assert.equal(records.graduationTargetCredits, 132);
  assert.equal(Object.keys(records.courses).length, 51);
  assert.equal(Object.values(records.courses).reduce((sum, course) => sum + course.credits, 0), 137);
  assert.equal(Object.values(records.courses).filter((course) => course.timetableVerified).length, 45);
  assert.match(archiveScript, /resolveArchiveUrl\("academic-record\.html"\)/);
});
