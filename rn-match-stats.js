/* RIVALSNOTEBOOK match statistics. The notebook renderer owns both panels.
   Only the aggregate feeds are shared. Rankings are computed on this device. */
(() => {
  'use strict';
  const modeKey = 'rnRecommendationMode';
  const cacheKey = 'rnMatchStats:v1';
  const hour = 3600000;
  const prior = 400;
  const aliases = new Map([
    ['deadpoolvanguard','deadpoolv'], ['deadpoolduelist','deadpoold'],
    ['deadpoolstrategist','deadpools'], ['brucebanner','hulk']
  ]);
  function key(name) {
    const slug = String(name).toLowerCase().replace(/[^a-z0-9]/g,'');
    return aliases.get(slug) || slug;
  }

  // Add log odds for teammates and subtract for opponents. This gives a bounded
  // expectation with symmetric duos and complementary opposite matchups.
  function expectation(a, b, ally) {
    const other = ally ? b : 1 - b;
    const win = a * other;
    return win / (win + (1-a) * (1-other));
  }

  function buildModel(data, roster) {
    if (data?.version !== 1 || !Number.isFinite(data.generatedAt) || !Array.isArray(data.heroes))
      throw new Error('Invalid snapshot');
    const byName = new Map(roster.map(h => [key(h.name),h]));
    const ids = new Map();
    for (const [id,name,rate] of data.heroes) {
      const hero = byName.get(key(name));
      if (hero && Number.isFinite(rate) && rate > 0 && rate < 1) ids.set(id,{hero,rate});
    }
    const tables = {};
    for (const kind of ['counter_tip','synergy']) {
      const table = new Map();
      for (const [one,two,rate,n] of data[kind]) {
        const a = ids.get(one), b = ids.get(two);
        if (!a || !b || a.hero === b.hero || !Number.isFinite(rate) || rate < 0 || rate > 1 ||
            !Number.isSafeInteger(n) || n <= 0) continue;
        const expected = expectation(a.rate,b.rate,kind === 'synergy');
        const edge = (rate - expected) * n / (n + prior);
        if (!table.has(a.hero.name)) table.set(a.hero.name,new Map());
        table.get(a.hero.name).set(b.hero.name,{target:b.hero,rate,n,expected,edge});
      }
      if (!table.size) throw new Error('No known pairs');
      tables[kind] = table;
    }
    return {tables, generatedAt:data.generatedAt};
  }

  function rank(table, picks, roster, kind, sort) {
    const targets = [...new Set(picks)];
    const rows = [], active = [];
    for (const hero of roster) {
      const pairs = table.get(hero.name);
      if (!pairs) continue;
      const selected = kind === 'synergy' && targets.includes(hero.name);
      const values = targets.map(name => pairs.get(name)).filter(Boolean);
      if (selected) {
        for (const p of values) {
          if (hero.name < p.target.name) active.push({hero,...p});
        }
        continue;
      }
      if (!values.length) continue;
      const mean = field => values.reduce((sum, p) => sum + p[field],0) / values.length;
      rows.push({hero, values, edge:mean('edge'), rate:mean('rate')});
    }
    // Never let a partial observation outrank complete coverage.
    rows.sort((a,b) => b.values.length - a.values.length || b[sort] - a[sort] ||
      a.hero.name.localeCompare(b.hero.name));
    return {rows,active};
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {buildModel,expectation,rank};
    return;
  }

  window.createRivalsStats = function createRivalsStats(roster, redraw, esc) {
    let on = false, model = null, loading = false, failed = false, fetchedAt = 0;
    const sizes = new Intl.NumberFormat('en-US');
    const percent = rate => (rate*100).toFixed(1) + '%';
    const points = value => {
      const n = Math.round(value*1000);
      return (n > 0 ? '+' : n < 0 ? '−' : '') + (Math.abs(n)/10).toFixed(1) + ' pp';
    };
    const tone = x => Math.abs(x) < 0.0005 ? 'even' : x > 0 ? 'up' : 'down';
    const roles = ['All','Vanguard','Duelist','Strategist'];
    const portrait = h => `<img class="rn-stat-face" src="${esc(h.img)}" alt="" loading="lazy">`;
    const source = '<a href="https://batru.gg" target="_blank" rel="noopener noreferrer">batru.gg ↗</a>';
    try { on = localStorage.getItem(modeKey) === 'stats'; } catch {}

    function restore() {
      try {
        const saved = JSON.parse(localStorage.getItem(cacheKey));
        if (!saved || !Number.isFinite(saved.time) || saved.time > Date.now() ||
            Date.now() - saved.time > 7*24*hour) return;
        model = buildModel(saved.data,roster);
        fetchedAt = saved.time;
      } catch { /* Browser storage may be unavailable. */ }
    }

    async function load() {
      if (loading) return;
      loading = true;
      failed = false;
      const controller = new AbortController();
      const cleanup = setTimeout(() => controller.abort(),15000);
      try {
        const response = await fetch('/api/rivals-stats',{signal:controller.signal, credentials:'omit'});
        if (!response.ok) throw new Error('Feed unavailable');
        const data = await response.json();
        const next = buildModel(data,roster);
        model = next;
        fetchedAt = Date.now();
        try { localStorage.setItem(cacheKey,JSON.stringify({time:fetchedAt,data})); } catch {}
      } catch {
        failed = true;
      } finally {
        clearTimeout(cleanup);
        loading = false;
        if (on) redraw();
      }
    }

    function setup(panel) {
      const page = panel.mount.closest('main');
      const head = page.querySelector('.picker .panel-top');
      const group = document.createElement('div');
      group.className = 'rn-mode';
      group.setAttribute('role','group');
      group.setAttribute('aria-label','Recommendation mode');
      group.innerHTML = '<button type="button" data-rn-mode="notebook" title="Your notes and community inputs">Notebook mode</button>' +
        '<button type="button" data-rn-mode="stats" title="Win rates from tracked matches">By Stats</button>';
      head.append(group);
      const prefs = panel.stats = {role:'All',sort:'edge',group,page};
      group.addEventListener('click',event => {
        const button = event.target.closest('[data-rn-mode]');
        if (!button || on === (button.dataset.rnMode === 'stats')) return;
        on = !on;
        try { localStorage.setItem(modeKey,on ? 'stats' : 'notebook'); } catch {}
        if (on) failed = false;
        redraw();
      });
      panel.mount.addEventListener('click',event => {
        const target = event.target.closest('[data-stat-action]');
        if (!target) return;
        if (target.dataset.statAction === 'retry') {
          load();
          redraw();
        }
      });
      panel.mount.addEventListener('change',event => {
        const field = event.target.dataset.statFilter;
        if (field !== 'role' && field !== 'sort') return;
        prefs[field] = event.target.value;
        redraw();
        panel.mount.querySelector('[data-stat-filter="'+field+'"]')?.focus({preventScroll:true});
      });
    }

    function controls(prefs) {
      return `<div class="rn-stat-controls">
        <label>Role <select data-stat-filter="role">${roles.map(r =>
          '<option'+(prefs.role === r ? ' selected' : '')+'>'+r+'</option>').join('')}</select></label>
        <label>Sort by <select data-stat-filter="sort">
          <option value="edge" ${prefs.sort==='edge'?'selected':''}>Advantage</option>
          <option value="rate" ${prefs.sort==='rate'?'selected':''}>Win rate</option>
        </select></label>
      </div>`;
    }

    function pairLine(row,ally) {
      return `<div class="rn-pair-line">
        <div>${portrait(row.target)}<span>${ally?'With':'Vs'} ${esc(row.target.name)}</span></div>
        <div>${sizes.format(row.n)} matches · ${percent(row.rate)} wins · ${percent(row.expected)} expected</div>
        <b class="${tone(row.edge)}">${points(row.edge)}</b>
      </div>`;
    }

    function card(row, idx, picks, ally) {
      const {hero,rate,edge,values} = row;
      const missing = picks.filter(name => !values.some(p => p.target.name === name));
      const sample = picks.length === 1 ? sizes.format(values[0].n)+' matches' :
        values.length+' / '+picks.length+' pairs';
      return `<details class="rn-stat-row" data-stat-hero="${esc(hero.name)}">
        <summary>
          <span class="rn-stat-position">${idx+1}</span>${portrait(hero)}
          <span class="rn-stat-name"><strong>${esc(hero.name)}</strong><small>${esc(hero.role)} · ${sample}</small></span>
          <span class="rn-stat-rate">${percent(rate)}</span>
          <b class="rn-stat-edge ${tone(edge)}">${points(edge)}</b>
        </summary>
        <div class="rn-stat-breakdown">${values.map(p=>pairLine(p,ally)).join('')}
        ${missing.length ? '<div class="rn-stat-note">No pair data for '+esc(missing.join(', '))+'.</div>' : ''}</div>
      </details>`;
    }
    function markup(panel, picks) {
      const ally = panel.kind === 'synergy';
      const date = model && new Date(model.generatedAt).toLocaleDateString('en-US',{
        month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
      });
      const stamp = date ? ' · '+date+' UTC' : '';
      const credit = `<div class="rn-stat-source">Match data from ${source}${stamp}</div>`;
      let html = '';
      if (failed) html += `<div role="status" class="rn-stat-alert">${model ?
        'Showing saved stats. The latest update failed.' : 'Could not load match data. Notebook mode is still available.'}
        <button class="btn" type="button" data-stat-action="retry">Retry</button></div>`;
      if (loading) html += '<p class="rn-stat-note" role="status">'+(model?'Updating':'Loading')+' match data…</p>';
      if (!model) return '<div class="rn-stats">' + credit + html + '</div>';
      const table = model.tables[panel.kind];
      const uncovered = roster.filter(h=>!table.has(h.name)).map(h=>h.name);
      const {role,sort} = panel.stats;
      const {rows,active} = rank(table,picks,roster,panel.kind,sort);
      const filtered = rows.filter(r=>role==='All'||r.hero.role===role);
      const withOrVs = ally ? 'with' : 'against';
      const unavailable = picks.filter(name => !table.has(name));
      if (!picks.length) html += `<div class="rn-stat-empty"><strong>Select ${ally?'an ally':'an enemy'} to begin.</strong>
        <span>See which heroes win more often than expected ${withOrVs} your selections.</span></div>`;
      if (unavailable.length) html += `<div class="rn-stat-alert">No stats for ${esc(unavailable.join(', '))}. Excluded from averages.</div>`;
      if (active.length) {
        html += `<details class="rn-active-duos" open><summary>Selected duos (${active.length})</summary>${
          active.map(p=>`<div class="rn-pair-line"><div>${portrait(p.hero)}${portrait(p.target)}
            <span>${esc(p.hero.name)} + ${esc(p.target.name)}</span></div>
            <div>${sizes.format(p.n)} matches · ${percent(p.rate)} wins · ${percent(p.expected)} expected</div>
            <b class="${tone(p.edge)}">${points(p.edge)}</b></div>`).join('')
        }</details>`;
      }
      if (picks.length && rows.length) {
        html += controls(panel.stats);
        html += `<div class="rn-stat-labels"><span>${ally?'Teammates':'Counterpicks'} · ${filtered.length}</span>
          <span>${picks.length>1?'Avg. WR':'Win rate'}</span><span>Advantage</span></div>`;
        if (picks.length>1) html += '<div class="rn-stat-note">Average of available pairs, ranked by coverage first. Each pair counts equally.</div>';
        html += filtered.map((r,i)=>card(r,i,picks,ally)).join('') ||
          '<div class="rn-stat-empty">No matching heroes. Try a different role.</div>';
      } else if (picks.length && !unavailable.length && !active.length) {
        html += '<div class="rn-stat-empty">No published pairs for this selection.</div>';
      }
      const info = `<details class="rn-stat-info"><summary>How to read the stats · ${table.size} of ${roster.length} heroes</summary>
        <p>Win rate is the share of games won ${withOrVs} the selected hero. Expand a row for pair counts and expected rates.</p>
        <p>Advantage is the difference from expected in percentage points (pp). We ${ally?'multiply both heroes’ win odds':'divide the candidate’s win odds by the opponent’s'} to get the expected odds, then convert to a rate. We scale the difference by matches ÷ (matches + ${prior}) to temper small samples.</p>
        <p>These are match results. Swaps and team choices can affect them. They do not predict individual duels or a full team’s chance to win.</p>
        ${uncovered.length?'<p>Missing from this feed: '+esc(uncovered.join(', '))+'.</p>':''}
        <a href="https://batru.gg/marvel-rivals/methodology" target="_blank" rel="noopener noreferrer">Source methodology ↗</a></details>`;
      return '<div class="rn-stats">' + credit + info + html + '</div>';
    }

    function render(panel,picks) {
      if (!panel.stats) setup(panel);
      const prefs = panel.stats;
      prefs.page.classList.toggle('rn-by-stats',on);
      prefs.group.querySelectorAll('button').forEach(button=>{
        button.setAttribute('aria-pressed',String((button.dataset.rnMode === 'stats') === on));
      });
      panel.bar.hidden = on;
      if (!on) {
        prefs.last = null;
        return false;
      }
      if (!model && !loading && !failed) restore();
      if (!loading && !failed && Date.now()-fetchedAt >= 4*hour) load();
      const signature = JSON.stringify([picks,prefs.role,prefs.sort,model?.generatedAt,loading,failed]);
      if (prefs.last !== signature || !panel.mount.querySelector('.rn-stats')) {
        panel.mount.innerHTML = markup(panel,picks);
        prefs.last = signature;
      }
      return true;
    }
    return {render};
  };
})();
