'use strict';

// A single public "How to counter <enemy>" page per selected enemy. These are
// published duel/teamfight indices, from the listed candidate's perspective.
// https://www.counterwatch.gg/methodology
const base = 'https://www.counterwatch.gg/stats/marvel-rivals/counters/';
const heroes = new Set([
  'adam-warlock', 'angela', 'black-cat', 'black-panther', 'black-widow',
  'blade', 'bruce-banner', 'captain-america', 'cloak-dagger', 'cyclops',
  'daredevil', 'deadpool-duelist', 'deadpool-strategist', 'deadpool-vanguard', 'devil-dinosaur',
  'doctor-strange', 'dracula', 'elsa-bloodstone', 'emma-frost', 'gambit',
  'gorr-the-god-butcher', 'groot', 'hawkeye', 'hela', 'human-torch',
  'invisible-woman', 'iron-fist', 'iron-man', 'jeff-the-land-shark', 'jubilee',
  'loki', 'luna-snow', 'magik', 'magneto', 'mantis',
  'mister-fantastic', 'moon-knight', 'namor', 'nightcrawler', 'peni-parker',
  'phoenix', 'psylocke', 'rocket-raccoon', 'rogue', 'scarlet-witch',
  'spider-man', 'squirrel-girl', 'star-lord', 'storm', 'the-hood',
  'the-punisher', 'the-thing', 'thor', 'ultron', 'venom',
  'white-fox', 'winter-soldier', 'wolverine'
]);

function parseRatings(html, enemy) {
  // Use only the visible hero links in the server-rendered ranking. Ignore
  // embeds, scripts, other links, the ordinal, and unrelated win-rate fields.
  const page = html.replace(/<(script|style|svg|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g,'');
  const plain = str => str.replace(/<[^>]*>/g,' ').replace(/&minus;|&#8722;|−/g,'-')
    .replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim();
  const updated = plain(page).match(/\bupdated\s+([A-Z][a-z]{2,8} \d{1,2}, \d{4})\b/i)?.[1];
  const rows = new Map();
  const anchors = /<a\b[^>]*?\bhref=["'](?:https:\/\/www\.counterwatch\.gg)?\/stats\/marvel-rivals\/heroes\/([a-z0-9-]+)\/?["'][^>]*>([\s\S]*?)<\/a\s*>/gi;
  let links = 0;
  for (const [,candidate,body] of page.matchAll(anchors)) {
    links++;
    if (candidate === enemy || !heroes.has(candidate)) continue;
    const text = plain(body);
    const number = text.match(/(?:^|\s)([+-]\s*\d+(?:\.\d+)?|0\.0+|0)(?=\s|$)(?!\s*%)/);
    if (!number) continue;
    const rating = Number(number[1].replace(/\s/g,''));
    if (!Number.isFinite(rating) || Math.abs(rating) > 100) continue;
    const count = body.match(/\b([\d,]+)\s+players?\s+contributed\b/i)?.[1];
    const players = count ? Number(count.replaceAll(',','')) : null;
    const prev = rows.get(candidate);
    if (prev && prev[1] !== rating) throw new Error('Conflicting counter rows');
    if (!prev || players) rows.set(candidate,[candidate,rating,Number.isSafeInteger(players) && players>0 ? players : null]);
  }
  // Detect an error page or a truncated list of highlights. Missing pairs
  // stay absent rather than contributing a fabricated neutral rating.
  if (rows.size < heroes.size / 2) throw new Error('Incomplete rankings (' + rows.size + ' rows, ' + links + ' links)');
  return {version:1,enemy,updated:updated || null,ratings:[...rows.values()]};
}

module.exports = async function handler(req,res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow','GET');
    return res.status(405).end();
  }
  const enemy = req.query?.hero;
  if (!heroes.has(enemy) || Object.keys(req.query).length !== 1)
    return res.status(400).json({error:'Select one supported enemy.'});
  try {
    const response = await fetch(base + enemy, {
      headers:{Accept:'text/html','User-Agent':'RIVALSNOTEBOOK/1.0 (+https://rivalsnote.vercel.app)'},
      redirect:'error',signal:AbortSignal.timeout(8500)
    });
    if (!response.ok) throw new Error('Counterwatch HTTP ' + response.status);
    const data = parseRatings(await response.text(),enemy);
    res.setHeader('Cache-Control','public, max-age=900, s-maxage=14400, stale-while-revalidate=21600');
    return res.status(200).json(data);
  } catch (error) {
    console.warn('Counter ratings unavailable:',error.message);
    res.setHeader('Cache-Control','no-store');
    return res.status(503).json({error:'Counter ratings are temporarily unavailable.'});
  }
};
