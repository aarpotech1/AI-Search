# AI Search — KUJO Web Sense

A small search engine built for one job: giving **KUJO** (the AARPOTECH merged
AI, `aarpotech1/kujo-testers`) its own way to search the web. It returns clean
JSON — titles, URLs, snippets — and can read a page down to plain text, with no
navigation or HTML noise. KUJO cites the results the same way he cites the
Captain's files: `[Source N]`.

No accounts, no keys, no dependencies. Node 22 standard library only.

## What is here

| Path | What it is |
| --- | --- |
| `server.mjs` | The HTTP server: `/search`, `/fetch`, `/health`, and the Web Sense console at `/` |
| `src/search.mjs` | Web search over DuckDuckGo's HTML endpoint, parsed into clean results |
| `src/extract.mjs` | Page reader: fetches a URL and returns its title and readable text |
| `src/html.mjs` | Entity decoding and tag stripping helpers |
| `public/index.html` | The Web Sense console — search, read pages, preview the source block KUJO gets |
| `kujo-adapter/web-sense.cjs` | Drop-in adapter that connects KUJO's `server.js` to this engine |

## Run it

Tap **Run** — it is a server app (Dockerfile at the top level), so the preview
link serves both the console and the API.

## The API for bots

`GET /search?q=your+query&count=6` — or `POST /search` with `{"query": "...", "count": 6}`.
`count` is 1 to 20 (default 8).

```json
{
  "query": "weather radar",
  "count": 2,
  "results": [
    {
      "title": "National Weather Service — Radar",
      "url": "https://www.weather.gov/radar",
      "snippet": "Latest radar imagery and station data."
    }
  ]
}
```

`GET /fetch?url=https://example.com/page&maxChars=8000` — returns
`{ "url", "title", "text", "truncated" }` with the page stripped to readable
text (`maxChars` 200–30000, default 8000).

`GET /health` — `{ "ok": true, "service": "ai-search", "startedAt": ... }`

CORS is open, so any bot or agent on another host can call it directly.

## Connect KUJO

KUJO's chat route in `server.js` already builds a source block from his library
and passes it to the model as `[Source N]`. Web Sense plugs into that same slot.

1. Publish this project and copy its preview link (the `…--preview.freemilk.app`
   address from Run).
2. In the KUJO repository, copy `kujo-adapter/web-sense.cjs` next to `server.js`.
3. In `server.js`, at the top with the other requires:
   ```js
   const { webSearch, mergeWebSources, wantsWeb } = require('./web-sense.cjs');
   ```
4. In the `POST /api/chat` handler, right after
   `const sources = retrieve(query, 4);` (change it from `const` to `let`) add:
   ```js
   let webSources = [];
   if (process.env.KUJO_SEARCH_URL && (sources.length < 2 || wantsWeb(query))) {
     try {
       const web = await webSearch(query, 4);
       webSources = mergeWebSources([], web, sources.length + 1);
     } catch {
       webSources = []; // stay in library mode if the web is unreachable
     }
   }
   const allSources = sources.concat(webSources);
   ```
   and pass `allSources` to `callGemini(recent, allSources, language)` and
   `publicSources(allSources)` in the response.
5. In the KUJO `SYSTEM_PROMPT`, add one line:
   > Sources whose text begins "Web result from" come from KUJO's own web search engine. Cite them as [Source N] and name the URL when you use them; link the Captain to it for anything live or time-sensitive.
6. Set `KUJO_SEARCH_URL` on KUJO's server (for example in its environment or
   Dockerfile) to this project's published base URL.

When the preview is on a different host than KUJO, that is fine — the engine
sends `Access-Control-Allow-Origin: *` and KUJO's server does the fetching, not
the browser.

## Notes

- Search results come from DuckDuckGo's HTML endpoint — free and keyless. If it
  is ever throttled, swap the fetch in `src/search.mjs` for an API-backed source;
  the rest of the engine and the KUJO adapter stay the same.
- The console's "What KUJO gets" panel shows the exact `[Source N]` block the
  adapter builds, so a query can be checked before KUJO ever sees it.
