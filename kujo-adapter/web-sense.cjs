'use strict';

// KUJO Web Sense adapter — drop this file into the KUJO repository (next to
// server.js) and wire it into the /api/chat route. See README.md, "Connect KUJO".
//
// Env: KUJO_SEARCH_URL = base URL of this search engine on its preview link,
// e.g. https://ai-search--preview.freemilk.app

const SEARCH_BASE = (process.env.KUJO_SEARCH_URL || '').trim().replace(/\/+$/, '');

async function webSearch(query, limit = 4) {
  if (!SEARCH_BASE) return [];
  const url = `${SEARCH_BASE}/search?q=${encodeURIComponent(query)}&count=${limit}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Web Sense returned HTTP ${response.status}`);
  const data = await response.json();
  return Array.isArray(data.results) ? data.results : [];
}

async function readPage(target, maxChars = 1400) {
  if (!SEARCH_BASE) return null;
  const url = `${SEARCH_BASE}/fetch?url=${encodeURIComponent(target)}&maxChars=${maxChars}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Web Sense returned HTTP ${response.status}`);
  return response.json();
}

// Join web results to KUJO's own source list so the model cites them the same
// way it cites the Captain's files: [Source N] Title.
function mergeWebSources(sources, results, startN) {
  let n = startN;
  const added = [];
  for (const result of results) {
    if (!result || !result.title || !result.url) continue;
    added.push({
      n,
      title: result.title,
      group: 'Web',
      heading: '',
      text: `Web result from ${result.url}\n${result.snippet || ''}`.trim(),
      excerpt: result.snippet || result.url,
    });
    n += 1;
  }
  return sources.concat(added);
}

function wantsWeb(query) {
  return /\b(search|web|online|internet|latest|news|today|current|price|weather|who is|what is|where is|when is)\b/i.test(String(query || ''));
}

module.exports = { webSearch, readPage, mergeWebSources, wantsWeb };
