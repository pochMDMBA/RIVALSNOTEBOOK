'use strict';

// Fixed public files only. Selections, notes and account data stay in the browser.
// Source and attribution policy: https://batru.gg/llms.txt
const origin = 'https://batru.gg/content/marvel-rivals/';
const feeds = ['tier-list', 'counters', 'synergy'];

async function download(feed) {
  const response = await fetch(origin + 'hero-' + feed + '.json', {
    headers: { Accept: 'application/json', 'User-Agent': 'RIVALSNOTEBOOK/1.0 (+https://rivalsnote.vercel.app)' },
    signal: AbortSignal.timeout(8500)
  });
  if (!response.ok) throw new Error(feed + ' HTTP ' + response.status);
  const data = await response.json();
  if (!Array.isArray(data?.heroes) || !Number.isFinite(Date.parse(data.generated_at))) {
    throw new Error('Invalid ' + feed + ' snapshot');
  }
  return data;
}

const valid = (id, rate, count) => Number.isSafeInteger(id) && id > 0 &&
  Number.isFinite(rate) && rate >= 0 && rate <= 1 && Number.isSafeInteger(count) && count > 0;

function compact([tier, counter, duo]) {
  const sources = [tier, counter, duo];
  if (tier.season == null || !sources.every(file => file.season === tier.season)) {
    throw new Error('Mismatched seasons');
  }
  const heroes = tier.heroes.filter(h => typeof h?.name === 'string' &&
    valid(h.hero_id, h.winrate, h.matches) && h.winrate > 0 && h.winrate < 1)
    .map(h => [h.hero_id, h.name, h.winrate]);
  const ids = new Set(heroes.map(h => h[0]));
  function pairs(data) {
    // Keep each direction as published. A missing row is never a 50% matchup.
    const rows = [];
    for (const h of data.heroes) {
      if (!ids.has(h?.hero_id)) continue;
      for (const p of [...(h.vs || []), ...(h.vs_more || [])]) {
        if (!valid(p?.opponent_id, p?.winrate, p?.matches) || !ids.has(p.opponent_id) ||
            p.opponent_id === h.hero_id) continue;
        rows.push([h.hero_id, p.opponent_id, p.winrate, p.matches]);
      }
    }
    if (!rows.length) throw new Error('Missing pair data');
    return rows;
  }
  return {
    version: 1, generatedAt: Math.min(...sources.map(s => Date.parse(s.generated_at))),
    heroes, counter_tip: pairs(counter), synergy: pairs(duo)
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }
  try {
    const stats = compact(await Promise.all(feeds.map(download)));
    res.setHeader('Cache-Control', 'public, max-age=900, s-maxage=14400, stale-while-revalidate=86400');
    return res.status(200).json(stats);
  } catch (error) {
    console.warn('Rivals stats unavailable:', error.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({error:'Stats are temporarily unavailable.'});
  }
};
