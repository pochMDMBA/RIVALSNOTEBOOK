/* RIVALSNOTEBOOK By Stats. Only the selected enemy's public hero slug is
   requested for counter ratings. All lineup calculations stay in the browser. */
(() => {
  'use strict';
  const modeKey = 'rnRecommendationMode';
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

  function heroSlug(name) {
    const slugs = {Hulk:'bruce-banner','Deadpool V':'deadpool-vanguard',
      'Deadpool D':'deadpool-duelist','Deadpool S':'deadpool-strategist'};
    return slugs[name] || name.toLowerCase().replace(/[^a-z0-9]+/g,'-');
  }

  // Synergies keep their expected win rate and small-sample adjustment.
  function expectation(a,b) {
    const win = a*b;
    return win / (win + (1-a)*(1-b));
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
    const table = new Map();
    for (const [one,two,rate,n] of data.synergy) {
      const a = ids.get(one), b = ids.get(two);
      if (!a || !b || a.hero === b.hero || !Number.isFinite(rate) || rate < 0 || rate > 1 ||
          !Number.isSafeInteger(n) || n <= 0) continue;
      const expected = expectation(a.rate,b.rate);
      const edge = (rate - expected) * n / (n + prior);
      if (!table.has(a.hero.name)) table.set(a.hero.name,new Map());
      table.get(a.hero.name).set(b.hero.name,{target:b.hero,rate,n,expected,edge});
    }
    if (!table.size) throw new Error('No known pairs');
    return {table,generatedAt:data.generatedAt};
  }

  function buildCounters(data,enemy,roster) {
    if (data?.version !== 1 || data.enemy !== heroSlug(enemy) || !Array.isArray(data.ratings))
      throw new Error('Unexpected enemy rating page');
    const bySlug = new Map(roster.map(h => [heroSlug(h.name),h]));
    const target = bySlug.get(data.enemy);
    const table = new Map();
    // Each page lists candidates AGAINST the chosen enemy. Keep the sign.
    for (const [slug,edge,players] of data.ratings) {
      const hero = bySlug.get(slug);
      if (!target || !hero || hero === target || !Number.isFinite(edge) || Math.abs(edge)>100) continue;
      table.set(hero.name,{target,edge,players:Number.isSafeInteger(players) && players>0 ? players : null});
    }
    if (!table.size) throw new Error('No known counters');
    return {table,updated:typeof data.updated==='string' ? data.updated : null};
  }

  function order(rows,sort) {
    // Never let a partial observation outrank complete coverage.
    return rows.sort((a,b) => b.values.length - a.values.length || b[sort] - a[sort] ||
      a.hero.name.localeCompare(b.hero.name));
  }

  function rankCounters(models,roster) {
    const rows = [];
    for (const hero of roster) {
      const values = models.map(m=>m?.table.get(hero.name)).filter(Boolean);
      if (!values.length) continue;
      // Equal weight per available enemy. Keep tenths exact for tied scores.
      const edge = values.reduce((sum,p)=>sum+Math.round(p.edge*10),0)/(10*values.length);
      rows.push({hero,values,edge});
    }
    return order(rows,'edge');
  }

  function rank(table, picks, roster, sort) {
    const targets = [...new Set(picks)];
    const rows = [], active = [];
    for (const hero of roster) {
      const pairs = table.get(hero.name);
      if (!pairs) continue;
      const selected = targets.includes(hero.name);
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
    return {rows:order(rows,sort),active};
  }

  // The notebook supplies only official records. Orient each pair toward the
  // suggestion, with one stable destination when both teammates are picked.
  function teamUpPairs(records,picks,roster) {
    const picked = new Set(picks);
    const names = new Map(roster.map(h=>[h.name.toLowerCase(),h.name]));
    const resolve = name => names.get(String(name).trim().toLowerCase());
    const links = [];
    for (const record of records) {
      const a = resolve(record.a), b = resolve(record.b);
      if (!a || !b || a===b || (!picked.has(a) && !picked.has(b))) continue;
      const active = picked.has(a) && picked.has(b);
      const [hero,ally] = (active ? a<b : picked.has(b)) ? [a,b] : [b,a];
      links.push({id:String(record.id||''),hero,ally,active,index:links.length,abilityTitle:record.abilityTitle});
    }
    return links;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {buildModel,expectation,rank,buildCounters,rankCounters,heroSlug,teamUpPairs};
    return;
  }

  window.createRivalsStats = function createRivalsStats(roster, redraw, esc, officialRecords = () => []) {
    let on = false;
    const feeds = new Map();
    const byName = new Map(roster.map(h=>[h.name,h]));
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

    function feedFor(enemy) {
      const id = enemy ? 'rnCounterRatings:v1:'+heroSlug(enemy) : 'rnSynergyStats:batru:v1';
      if (feeds.has(id)) return feeds.get(id);
      const entry = {id,model:null,time:0,loading:false,failed:false,
        url:enemy ? '/api/counter-ratings?hero='+encodeURIComponent(heroSlug(enemy)) : '/api/rivals-stats?v=3',
        parse:data=>enemy ? buildCounters(data,enemy,roster) : buildModel(data,roster)};
      try {
        const saved = JSON.parse(localStorage.getItem(id));
        if (saved && Number.isFinite(saved.time) && saved.time <= Date.now() && Date.now()-saved.time < 7*24*hour) {
          entry.model = entry.parse(saved.data);
          entry.time = saved.time;
        }
      } catch { /* Storage is optional. */ }
      feeds.set(id,entry);
      return entry;
    }

    async function load(entry) {
      if (entry.loading) return;
      entry.loading = true;
      entry.failed = false;
      const controller = new AbortController();
      const cleanup = setTimeout(() => controller.abort(),15000);
      try {
        const response = await fetch(entry.url,{signal:controller.signal,credentials:'omit'});
        if (!response.ok) throw new Error('Feed unavailable');
        const data = await response.json();
        entry.model = entry.parse(data);
        entry.time = Date.now();
        try { localStorage.setItem(entry.id,JSON.stringify({time:entry.time,data})); } catch {}
      } catch {
        entry.failed = true;
      } finally {
        clearTimeout(cleanup);
        entry.loading = false;
        if (on) redraw();
      }
    }

    function changeMode(next) {
      on = next;
      try { localStorage.setItem(modeKey,on ? 'stats' : 'notebook'); } catch {}
      if (on) for (const entry of feeds.values()) entry.failed = false;
      redraw();
    }

    function setup(panel) {
      const page = panel.mount.closest('main');
      const head = page.querySelector('.picker .panel-top');
      const group = document.createElement('div');
      group.className = 'rn-mode';
      group.setAttribute('role','group');
      group.setAttribute('aria-label','Recommendation mode');
      group.innerHTML = '<button type="button" data-rn-mode="notebook" title="Your notes and community inputs">Notebook</button>' +
        '<button type="button" data-rn-mode="stats" title="Matchup ratings for enemies and win rates for allies">By Stats</button>';
      head.append(group);
      const prefs = panel.stats = {role:'All',sort:'edge',group,page};
      group.addEventListener('click',event => {
        const button = event.target.closest('[data-rn-mode]');
        if (!button || on === (button.dataset.rnMode === 'stats')) return;
        changeMode(button.dataset.rnMode === 'stats');
      });
      panel.mount.addEventListener('click',event => {
        const target = event.target.closest('[data-stat-action]');
        if (!target) return;
        if (target.dataset.statAction === 'teamup' && on && panel.kind==='synergy') {
          const link = prefs.teamUps[Number(target.dataset.pair)];
          if (!link) return;
          panel.view = 'mine';
          panel.teamUpFocus = {...link,lineup:prefs.lineup,pending:true};
          changeMode(false);
          return;
        }
        if (target.dataset.statAction === 'dismiss-teamup') {
          panel.teamUpFocus = null;
          redraw();
          return;
        }
        if (target.dataset.statAction === 'retry') {
          for (const entry of prefs.entries) if (entry.failed) load(entry);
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

    function controls(prefs,synergy=true) {
      return `<div class="rn-stat-controls">
        <label>Role <select data-stat-filter="role">${roles.map(r =>
          '<option'+(prefs.role === r ? ' selected' : '')+'>'+r+'</option>').join('')}</select></label>
        ${synergy ? `<label>Sort by <select data-stat-filter="sort">
          <option value="edge" ${prefs.sort==='edge'?'selected':''}>Advantage</option>
          <option value="rate" ${prefs.sort==='rate'?'selected':''}>Win rate</option>
        </select></label>` : ''}
      </div>`;
    }

    function pairLine(row) {
      return `<div class="rn-pair-line">
        <div>${portrait(row.target)}<span>With ${esc(row.target.name)}</span></div>
        <div>${sizes.format(row.n)} matches · ${percent(row.rate)} wins · ${percent(row.expected)} expected</div>
        <b class="${tone(row.edge)}">${points(row.edge)}</b>
      </div>`;
    }

    function teamUpButton(link) {
      const title = esc('Open '+link.hero+' + '+link.ally+' Team-Up in Notebook');
      const ability = esc(link.abilityTitle || (link.hero+' + '+link.ally));
      // The portrait identifies the selected ally, even when the skill belongs to the suggestion.
      const ally = byName.get(link.ally);
      const initials = link.ally.split(/\s+/).map(word=>word[0]).slice(0,2).join('');
      const image = ally?.img ? `<img src="${esc(ally.img)}" alt="" loading="lazy" onerror="this.remove()">` : '';
      return `<button type="button" class="rn-teamup-jump" data-stat-action="teamup" data-pair="${link.index}"
        aria-label="OFFICIAL TEAMUP WITH ${esc(link.ally)} - ${ability}. ${title}" title="${title}">
        <span class="combo-official rn-post-rating-official">OFFICIAL TEAMUP</span>
        <span class="rn-teamup-ally">
          <span class="reason-vs rn-synergy-with-label">WITH</span>
          <span class="rn-post-pair-avatar rn-synergy-team-avatar" aria-hidden="true">${image}<span>${esc(initials)}</span></span>
          <span class="rn-synergy-team-name">${esc(link.ally)}</span>
        </span>
        <span class="rn-teamup-skill"><span aria-hidden="true">-</span>
          <span class="rn-official-teamup-name">${ability}</span>
        </span>
      </button>`;
    }

    function withTeamUps(content,links) {
      if (!links.length) return content;
      return `<div class="rn-teamup-match">${content}
        <div class="rn-teamup-actions">${links.map(teamUpButton).join('')}</div></div>`;
    }

    // Keep official links available even if Batru has no data for a teammate.
    function unrankedTeamUps(links,loading=false) {
      if (!links.length) return '';
      return `<section class="rn-teamup-unrated"><div class="rn-stat-note">Official Team-Ups${loading?'':' without stats'}</div>${
        links.map(link=>`<div>${portrait(byName.get(link.hero))}
          <strong>${esc(link.hero)}${link.active?' + '+esc(link.ally):''}</strong>${teamUpButton(link)}</div>`).join('')
      }</section>`;
    }

    function card(row, idx, picks) {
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
        <div class="rn-stat-breakdown">${values.map(pairLine).join('')}
        ${missing.length ? '<div class="rn-stat-note">No pair data for '+esc(missing.join(', '))+'.</div>' : ''}</div>
      </details>`;
    }
    function synergyMarkup(panel, picks) {
      const [{model,failed,loading}] = panel.stats.entries;
      const date = model && new Date(model.generatedAt).toLocaleDateString('en-US',{
        month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
      });
      const stamp = date ? ' · '+date+' UTC' : '';
      const credit = `<div class="rn-stat-source">Match data from ${source}${stamp}</div>`;
      let html = '';
      if (failed) html += `<div role="status" class="rn-stat-alert">${model ?
        'Showing saved stats. The latest update failed.' : 'Could not load match data. Notebook is still available.'}
        <button class="btn" type="button" data-stat-action="retry">Retry</button></div>`;
      if (loading) html += '<p class="rn-stat-note" role="status">'+(model?'Updating':'Loading')+' match data…</p>';
      if (!picks.length) return '<div class="rn-stats">'+credit+'<div class="rn-stat-empty"><strong>Select an ally to begin.</strong>See which heroes win more often than expected with your selections.</div></div>';
      const links = panel.stats.teamUps;
      if (!model) return '<div class="rn-stats">' + credit + html + unrankedTeamUps(links,loading) + '</div>';
      const table = model.table;
      const uncovered = roster.filter(h=>!table.has(h.name)).map(h=>h.name);
      const {role,sort} = panel.stats;
      const {rows,active} = rank(table,picks,roster,sort);
      const filtered = rows.filter(r=>role==='All'||r.hero.role===role);
      const unavailable = picks.filter(name => !table.has(name));
      if (unavailable.length) html += `<div class="rn-stat-alert">No stats for ${esc(unavailable.join(', '))}. Excluded from averages.</div>`;
      const unrated = links.filter(link => link.active
        ? !active.some(p=>p.hero.name===link.hero && p.target.name===link.ally)
        : !rows.some(r=>r.hero.name===link.hero) &&
          (!rows.length || role==='All' || roster.some(h=>h.name===link.hero && h.role===role)));
      if (active.length) {
        html += `<details class="rn-active-duos" open><summary>Selected duos (${active.length})</summary>${
          active.map(p=>withTeamUps(`<div class="rn-pair-line"><div>${portrait(p.hero)}${portrait(p.target)}
            <span>${esc(p.hero.name)} + ${esc(p.target.name)}</span></div>
            <div>${sizes.format(p.n)} matches · ${percent(p.rate)} wins · ${percent(p.expected)} expected</div>
            <b class="${tone(p.edge)}">${points(p.edge)}</b></div>`,
            links.filter(link=>link.active && link.hero===p.hero.name && link.ally===p.target.name))).join('')
        }</details>`;
      }
      if (rows.length) html += controls(panel.stats);
      html += unrankedTeamUps(unrated);
      if (rows.length) {
        html += `<div class="rn-stat-labels"><span>Teammates · ${filtered.length}</span>
          <span>${picks.length>1?'Avg. WR':'Win rate'}</span><span>Advantage</span></div>`;
        if (picks.length>1) html += '<div class="rn-stat-note">Average of available pairs, ranked by coverage first. Each pair counts equally.</div>';
        html += filtered.map((r,i)=>withTeamUps(card(r,i,picks),
          links.filter(link=>!link.active && link.hero===r.hero.name))).join('') ||
          '<div class="rn-stat-empty">No matching heroes. Try a different role.</div>';
      } else if (!unavailable.length && !active.length) {
        html += '<div class="rn-stat-empty">No published pairs for this selection.</div>';
      }
      const info = `<details class="rn-stat-info"><summary>How to read the stats · ${table.size} of ${roster.length} heroes</summary>
        <p>Win rate is the share of games won with the selected hero. Expand a row for pair counts and expected rates.</p>
        <p>Advantage is the difference from expected in percentage points (pp). We multiply both heroes’ win odds to get the expected odds, then convert to a rate. We scale the difference by matches ÷ (matches + ${prior}) to temper small samples.</p>
        <p>These are match results. Swaps and team choices can affect them. They do not predict individual duels or a full team’s chance to win.</p>
        ${uncovered.length?'<p>Missing from this feed: '+esc(uncovered.join(', '))+'.</p>':''}
        <a href="https://batru.gg/marvel-rivals/methodology" target="_blank" rel="noopener noreferrer">Source methodology ↗</a></details>`;
      return '<div class="rn-stats">' + credit + info + html + '</div>';
    }

    const counterBase = 'https://www.counterwatch.gg/stats/marvel-rivals/counters/';
    const external = (url,label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
    const rating = n => (n>0?'+':n<0?'−':'') + Math.abs(n).toFixed(Number.isInteger(n*10)?1:2);
    const sample = n => n ? sizes.format(n)+' players' : 'Player count unavailable';
    function counterCard(row,idx,picks) {
      const {hero,edge,values} = row;
      const multi = picks.length>1;
      const count = multi ? values.length+'/'+picks.length : values[0].players ? sizes.format(values[0].players) : '—';
      const missing = picks.filter(name=>!values.some(p=>p.target.name===name));
      const label = multi ? values.filter(p=>p.edge>0).length+' favorable' :
        (edge>0?'Counters ':edge<0?'Countered by ':'Even with ')+picks[0];
      return `<details class="rn-stat-row" data-stat-hero="${esc(hero.name)}">
        <summary>
          <span class="rn-stat-position">${idx+1}</span>${portrait(hero)}
          <span class="rn-stat-name"><strong>${esc(hero.name)}</strong><small>${esc(hero.role)} · ${esc(label)}</small></span>
          <span class="rn-stat-rate">${count}</span><b class="rn-stat-edge ${tone(edge)}">${rating(edge)}</b>
        </summary>
        <div class="rn-stat-breakdown">${values.map(p=>{
          const direction = p.edge>0 ? hero.name+' counters '+p.target.name :
            p.edge<0 ? p.target.name+' counters '+hero.name : hero.name+' is even with '+p.target.name;
          return `<div class="rn-pair-line"><div>${portrait(p.target)}<span>${esc(direction)}</span></div>
            <div>${sample(p.players)} · ${external(counterBase+heroSlug(p.target.name),'Counterwatch')}</div>
            <b class="${tone(p.edge)}">${rating(p.edge)}</b></div>`;
        }).join('')}
        ${missing.length?'<div class="rn-stat-note">No rating against '+esc(missing.join(', '))+'.</div>':''}</div>
      </details>`;
    }

    function counterMarkup(panel,picks) {
      const {entries,role} = panel.stats;
      const dates = [...new Set(entries.map(e=>e.model?.updated).filter(Boolean))];
      const url = picks.length===1 ? counterBase+heroSlug(picks[0]) : counterBase.slice(0,-1);
      let html = `<div class="rn-stat-source">Duel and teamfight ratings from ${external(url,'Counterwatch')}${dates.length?' · '+esc(dates.join(' / ')):''}</div>
        <details class="rn-stat-info"><summary>How to read counter ratings</summary>
          <p>Positive favors your pick. Negative favors the enemy. Zero is even. The score measures matchup strength in duels and teamfights. It isn’t a win percentage.</p>
          <p>The player count shows how many people contributed to each rating. Expand a hero to see who counters whom.</p>
          ${external('https://www.counterwatch.gg/methodology','Source methodology')}</details>`;
      if (!picks.length) return html+`<div class="rn-stat-empty"><strong>Select an enemy to begin.</strong>
        <span>See which heroes counter them and which picks are at a disadvantage.</span></div>`;
      const failed = picks.filter((_,i)=>entries[i].failed);
      const loading = entries.some(e=>e.loading);
      if (failed.length) html += `<div role="status" class="rn-stat-alert">Could not refresh ratings for ${esc(failed.join(', '))}.
        ${entries.some(e=>e.failed && e.model)?'Showing saved ratings where available. ':''}Missing ratings are excluded.
        <button class="btn" type="button" data-stat-action="retry">Retry</button></div>`;
      if (loading) html += '<p class="rn-stat-note" role="status">Loading counter ratings…</p>';
      if (!entries.some(e=>e.model) || entries.some(e=>e.loading && !e.model)) return html;
      const multi = picks.length>1;
      const rows = rankCounters(entries.map(e=>e.model),roster).filter(r=>role==='All'||r.hero.role===role);
      html += controls(panel.stats,false);
      if (multi) html += '<div class="rn-stat-note">Each enemy counts equally. Incomplete matchups appear last. Expand a hero for individual ratings.</div>';
      if (!rows.length) return html+'<div class="rn-stat-empty">No rated heroes for this selection.</div>';
      let previous = '';
      for (const [i,row] of rows.entries()) {
        const group = row.values.length<picks.length ? 'Partial data' :
          row.edge>0 ? 'Favorable' : row.edge<0 ? 'Unfavorable' : 'Even';
        if (previous !== group) {
          html += `<div class="rn-stat-labels"><span>${group}</span><span>${multi?'Pairs':'Players'}</span>
            <span>${multi?'Avg. rating':'Rating'}</span></div>`;
          previous = group;
        }
        html += counterCard(row,i,picks);
      }
      return html;
    }

    function render(panel,picks) {
      if (!panel.stats) setup(panel);
      const prefs = panel.stats;
      prefs.page.classList.toggle('rn-by-stats',on);
      prefs.group.querySelectorAll('button').forEach(button=>{
        button.setAttribute('aria-pressed',String((button.dataset.rnMode === 'stats') === on));
      });
      panel.bar.hidden = on;
      const synergy = panel.kind === 'synergy';
      picks = [...new Set(picks)];
      prefs.lineup = JSON.stringify(picks);
      prefs.teamUps = on && synergy && picks.length ? teamUpPairs(officialRecords(),picks,roster) : [];
      if (on || panel.view!=='mine' || panel.teamUpFocus?.lineup!==prefs.lineup) panel.teamUpFocus = null;
      if (!on) {
        prefs.last = null;
        return false;
      }
      const entries = prefs.entries = synergy ? [feedFor(null)] : picks.map(feedFor);
      for (const entry of entries) {
        const age = Date.now()-entry.time;
        if (age >= 7*24*hour) entry.model = null;
        if (picks.length && !entry.loading && !entry.failed && (!entry.model || age >= 4*hour)) load(entry);
      }
      const signature = JSON.stringify([picks,prefs.role,prefs.sort,prefs.teamUps,
        entries.map(e=>[e.time,e.loading,e.failed,!!e.model])]);
      if (prefs.last !== signature || !panel.mount.querySelector('.rn-stats')) {
        panel.mount.innerHTML = synergy ? synergyMarkup(panel,picks) :
          '<div class="rn-stats">'+counterMarkup(panel,picks)+'</div>';
        prefs.last = signature;
      }
      return true;
    }
    return {render};
  };
})();
