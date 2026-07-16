# Soli's Archive — Sites runtime

This directory wraps the repository's static archive in the Sites vinext runtime.
The archive remains the source of truth; `scripts/stage-static.mjs` copies its
lightweight shell into `public/` before every development or production build.

## Architecture

- Static HTML, CSS, JavaScript, catalog data, and the search index are served
  from the Sites asset binding.
- Large document manifests, WebP pages, and PDFs are proxied from the existing
  GitHub Pages archive until they move to managed object storage.
- `worker/index.ts` adds security headers and resolves the deployment origin in
  Open Graph metadata.
- `.openai/hosting.json` stores the Sites project binding. It contains no
  repository credential or access token.

## Commands

```bash
npm ci
npm run dev
npm test
npm run lint
npm run build
```

`npm test` performs a production build, verifies the static-first response, and
checks the large-asset proxy contract. To regenerate the archive search index,
run this from the repository root:

```bash
python3 tools/build_search_index.py
```

Generated `public/`, `dist/`, `.wrangler/`, and dependency directories are
ignored by Git.
