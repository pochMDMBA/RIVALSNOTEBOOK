'use strict';

// The public Best Duos planner includes both heroes' rates and each unordered
// pair in one snapshot. No hero selections or account details leave the app.
const source = 'https://www.counterwatch.gg/stats/marvel-rivals/best-duos';
const validRate = n => Number.isFinite(n) && n >= 0 && n <= 1;

function parseDuos(page) {
  // Reassemble the serialized text before reading the two flat numeric arrays.
  // Treat all remote content as data. Never run the site's scripts.
  const frames = page.matchAll(/self\.__next_f\.push\((\[1,[^\n]*?\])\)\s*<\/script>/g);
  const data = Array.from(frames, m=>JSON.parse(m[1])[1]).join('');
  const pairs = data.match(/"synergies"\s*:\s*(\[[^\]]+\])/);
  const rates = data.match(/"heroOverallWinRates"\s*:\s*(\[[^\]]+\])/);
  if (!rates || !pairs) throw new Error('Missing Best Duos data');

  const directory = new Map();
  for (const [,id,slug] of data.matchAll(/"heroId"\s*:\s*(\d+)\s*,\s*"canonicalId"\s*:\s*"([a-z0-9-]+)"/g)) {
    directory.set(Number(id),slug);
  }
  const heroes = [];
  const ids = new Set();
  for (const {heroId:id,shrunkWinRate:rate} of JSON.parse(rates[1])) {
    if (!Number.isSafeInteger(id) || id <= 0 || !directory.has(id) || ids.has(id) ||
        !validRate(rate) || rate===0 || rate===1) continue;
    heroes.push([id,directory.get(id),rate]);
    ids.add(id);
  }
  const synergy = [], seen = new Set();
  for (const pair of JSON.parse(pairs[1])) {
    const {hero_id:a,ally_hero_id:b,total_matches:n,win_rate:raw,shrunk_win_rate:rate} = pair;
    // Counterwatch weights games by shared playtime. Effective counts can be
    // fractional, and the Best Duos threshold is applied before rounding.
    if (a===b || !ids.has(a) || !ids.has(b) || !validRate(raw) || !validRate(rate) ||
        !Number.isFinite(n) || n<200) continue;
    const key = Math.min(a,b)+'/'+Math.max(a,b);
    if (seen.has(key)) continue;
    seen.add(key);
    synergy.push([a,b,rate,n,raw]);
  }
  if (!synergy.length) throw new Error('No eligible pairs');
  const date = page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<[^>]*>/g,' ')
    .replace(/\s+/g,' ').match(/Last updated ([a-z]{3,9} \d{1,2}, \d{4})\b/i)?.[1];
  return {version:2,source:'counterwatch',updated:date || null,heroes,synergy};
}

module.exports = async function handler(req,res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).end();
  }
  try {
    const response = await fetch(source,{
      headers:{Accept:'text/html','User-Agent':'RIVALSNOTEBOOK/1.0 (+https://rivalsnote.vercel.app)'},
      redirect:'error',signal:AbortSignal.timeout(8500)
    });
    if (!response.ok) throw new Error('Counterwatch HTTP ' + response.status);
    const stats = parseDuos(await response.text());
    res.setHeader('Cache-Control','public, max-age=900, s-maxage=14400, stale-while-revalidate=21600');
    return res.status(200).json(stats);
  } catch (error) {
    console.warn('Best Duos unavailable:',error.name);
    res.setHeader('Cache-Control','no-store');
    return res.status(503).json({error:'Synergy stats are temporarily unavailable.'});
  }
};
