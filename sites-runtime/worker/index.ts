import handler from "vinext/server/app-router-entry";

interface Env {
  ASSETS: Fetcher;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const ARCHIVE_ASSET_ORIGIN = "https://solishim.github.io/Univ-Archive";
const STATIC_ASSET_PREFIXES = ["/assets/html/", "/assets/pdfs/"];

async function prepareResponse(response: Response, requestUrl: URL): Promise<Response> {
  const headers = new Headers(response.headers);
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "SAMEORIGIN");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");

  if (response.ok && headers.get("content-type")?.includes("text/html")) {
    const html = (await response.text()).replaceAll("__SITE_ORIGIN__", requestUrl.origin);
    headers.set("Content-Type", "text/html; charset=utf-8");
    headers.delete("Content-Length");
    return new Response(html, { status: response.status, headers });
  }

  return new Response(response.body, { status: response.status, headers });
}

const worker = {
  async fetch(request: Request, env: Env | undefined, ctx: ExecutionContext): Promise<Response> {
    if (!env?.ASSETS) {
      return prepareResponse(await handler.fetch(request, env, ctx), new URL(request.url));
    }

    const url = new URL(request.url);
    const assetUrl = new URL(url);

    if (assetUrl.pathname === "/") {
      assetUrl.pathname = "/index.html";
    }

    const localResponse = await env.ASSETS.fetch(new Request(assetUrl, request));

    if (localResponse.status !== 404) {
      return prepareResponse(localResponse, url);
    }

    if (STATIC_ASSET_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
      const upstreamUrl = new URL(`${ARCHIVE_ASSET_ORIGIN}${url.pathname}${url.search}`);
      const upstreamHeaders = new Headers();

      for (const name of ["accept", "accept-encoding", "if-none-match", "if-modified-since", "range"]) {
        const value = request.headers.get(name);
        if (value) {
          upstreamHeaders.set(name, value);
        }
      }

      const upstreamResponse = await fetch(upstreamUrl, {
        method: request.method === "HEAD" ? "HEAD" : "GET",
        headers: upstreamHeaders,
      });
      return prepareResponse(upstreamResponse, url);
    }

    return prepareResponse(await handler.fetch(request, env, ctx), url);
  },
};

export default worker;
