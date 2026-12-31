/* RIVALSNOTEBOOK Draft Builder. Only the selected enemy's public hero slug is
   requested for counter ratings. All lineup calculations stay in the browser. */
(() => {
  'use strict';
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
    for (const [slug,edge] of data.ratings) {
      const hero = bySlug.get(slug);
      if (!target || !hero || hero === target || !Number.isFinite(edge) || Math.abs(edge)>100) continue;
      table.set(hero.name,{target,edge});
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
    const rows = [];
    for (const hero of roster) {
      const pairs = table.get(hero.name);
      if (!pairs || targets.includes(hero.name)) continue;
      const values = targets.map(name => pairs.get(name)).filter(Boolean);
      if (!values.length) continue;
      const mean = field => values.reduce((sum, p) => sum + p[field],0) / values.length;
      rows.push({hero, values, edge:mean('edge'), rate:mean('rate')});
    }
    return {rows:order(rows,sort)};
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
      links.push({id:String(record.id||''),hero,ally,active,index:links.length,beneficiary:resolve(record.beneficiary)});
    }
    return links;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {buildModel,expectation,rank,buildCounters,rankCounters,heroSlug,teamUpPairs};
    return;
  }

  window.createRivalsStats = function createRivalsStats(roster, openTeamUp, esc, officialRecords = () => [], notebook = {}) {
    const panels = new Map();
    const roleFilters = document.getElementById('draftRoles');
    const roles = ['Vanguard','Duelist','Strategist'];
    const readRoles = () => roleFilters
      ? Array.from(roleFilters.querySelectorAll('input:checked'),input=>input.value)
      : roles;
    try {
      const saved = JSON.parse(localStorage.getItem('rnDraftRoles'));
      if (roleFilters && Array.isArray(saved) && saved.every(role=>roles.includes(role))) {
        for (const input of roleFilters.querySelectorAll('input')) input.checked = saved.includes(input.value);
      }
    } catch { /* Use the default selections when storage is unavailable. */ }
    let visibleRoles = readRoles();
    roleFilters?.addEventListener('change', () => {
      visibleRoles = readRoles();
      try { localStorage.setItem('rnDraftRoles',JSON.stringify(visibleRoles)); } catch {}
      for (const panel of panels.values()) {
        draw(panel);
        panel.mount.scrollTop = 0;
      }
    });
    const feeds = new Map();
    const byName = new Map(roster.map(h=>[h.name,h]));
    const sizes = new Intl.NumberFormat('en-US');
    const percent = rate => (rate*100).toFixed(1) + '%';
    const points = value => {
      const n = Math.round(value*1000);
      return (n > 0 ? '+' : n < 0 ? '−' : '') + (Math.abs(n)/10).toFixed(1) + ' pp';
    };
    const tone = x => Math.abs(x) < 0.0005 ? 'even' : x > 0 ? 'up' : 'down';
    const portrait = h => `<img class="rn-stat-face" src="${esc(h.img)}" alt="" loading="lazy">`;
    const source = '<a href="https://batru.gg" target="_blank" rel="noopener noreferrer">batru.gg ↗</a>';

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
        // A late response must never touch the other list or a Notebook page.
        for (const panel of panels.values()) {
          if (panel.entries.includes(entry) && !panel.page.classList.contains('hidden')) draw(panel);
        }
      }
    }

    function setup(mount,kind) {
      const panel = {mount,kind,page:mount.closest('main'),sort:'edge'};
      panels.set(kind,panel);
      mount.addEventListener('click',event => {
        const target = event.target.closest('[data-stat-action]');
        if (!target) return;
        if (target.dataset.statAction === 'teamup') {
          const link = panel.teamUps[Number(target.dataset.pair)];
          if (link) openTeamUp(link);
        } else if (target.dataset.statAction === 'notebook') {
          if (panel.notebookHeroes.has(target.dataset.heroName)) notebook.open(kind,target.dataset.heroName);
        } else if (target.dataset.statAction === 'retry') {
          for (const entry of panel.entries) if (entry.failed) load(entry);
          draw(panel);
        } else if (target.dataset.statAction === 'sort') {
          panel.sort = target.dataset.sort;
          draw(panel);
          mount.querySelector('[data-sort="'+panel.sort+'"]')?.focus({preventScroll:true});
        }
      });
      return panel;
    }

    function pairLine(row) {
      return `<div class="rn-pair-line">
        <div>${portrait(row.target)}<span>With ${esc(row.target.name)}</span></div>
        <div>${sizes.format(row.n)} matches · ${percent(row.rate)} wins · ${percent(row.expected)} expected</div>
        <b class="${tone(row.edge)}">${points(row.edge)}</b>
      </div>`;
    }

    const teamUpBadge = `<span class="rn-teamup-label">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round">
        <path d="M9 15l6-6M7 12l-1 1a4 4 0 0 0 5.7 5.7l3-3M17 12l1-1a4 4 0 0 0-5.7-5.7l-3 3"/>
      </svg>OFFICIAL TEAMUP
    </span>`;

    function teamUpPortrait(name) {
      const img = byName.get(name)?.img;
      const initials = name.split(/\s+/).map(word=>word[0]).slice(0,2).join('');
      const image = img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : '';
      return `<span class="rn-teamup-avatar" aria-hidden="true">${image}<span>${esc(initials)}</span></span>`;
    }

    function teamUpButton({ally,hero,beneficiary,index}, includeBadge) {
      // The selected ally stays on the left. Only the arrow changes direction.
      const direction = beneficiary===ally ? 'left' : beneficiary===hero ? 'right' : 'unknown';
      const symbol = {left:'←',right:'→',unknown:'+'}[direction];
      const title = esc(ally+' '+symbol+' '+hero+' · Official Team-Up · Open in Notebook');
      const label = esc('Open '+ally+' + '+hero+' Team-Up in Notebook'+(beneficiary?'. Benefits '+beneficiary:''));
      return `<button type="button" class="rn-teamup-jump" data-stat-action="teamup" data-pair="${index}"
        aria-label="${label}" title="${title}">
        ${includeBadge?teamUpBadge:''}
        <span class="rn-teamup-ability" data-benefit="${direction}">
          ${teamUpPortrait(ally)}
          <svg class="rn-teamup-arrow" aria-hidden="true" viewBox="0 0 24 16" fill="none" stroke="currentColor"
            stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">
            <path d="${direction==='unknown'?'M6 8h12M12 2v12':'M2 8h19M15 2l6 6-6 6'}"/>
          </svg>
          ${teamUpPortrait(hero)}
        </span>
      </button>`;
    }

    function recommendation(panel,hero,content,links=[]) {
      const title = esc('Open '+hero.name+' in My Notebook');
      const button = panel.notebookHeroes.has(hero.name) ? `<button class="rn-notebook-jump" type="button"
        data-stat-action="notebook" data-hero-name="${esc(hero.name)}" title="${title}" aria-label="${title}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14" stroke-linejoin="round"/>
        </svg><span>Notebook</span></button>` : '';
      const single = links.length===1;
      const teamUps = links.length ? `<div class="rn-teamup-stack">
        ${single?'':teamUpBadge}
        ${links.map(link=>teamUpButton(link,single)).join('')}
      </div>` : '';
      const footer = button || teamUps ? `<div class="rn-draft-actions">${button}${teamUps}</div>` : '';
      return `<div class="rn-draft-card${teamUps?' rn-teamup-match':''}">${content}${footer}</div>`;
    }

    function card(row, idx, picks) {
      const {hero,rate,edge,values} = row;
      const missing = picks.filter(name => !values.some(p => p.target.name === name));
      return `<details class="rn-stat-row" data-stat-hero="${esc(hero.name)}">
        <summary>
          <span class="rn-stat-position">${idx+1}</span>${portrait(hero)}
          <span class="rn-stat-name"><strong>${esc(hero.name)}</strong></span>
          <span class="rn-stat-rate">${percent(rate)}</span>
          <b class="rn-stat-edge ${tone(edge)}">${points(edge)}</b>
        </summary>
        <div class="rn-stat-breakdown">${values.map(pairLine).join('')}
        ${missing.length ? '<div class="rn-stat-note">No pair data for '+esc(missing.join(', '))+'.</div>' : ''}</div>
      </details>`;
    }

    function columnLabels(headings, hint = '') {
      return `<div class="rn-stat-labels"${hint?' title="'+esc(hint)+'"':''}>${headings}</div>`;
    }

    // Filter after ranking so column choices never change scores or tie breaks.
    function roleGrid(rows, renderRow) {
      let tracks = 1;
      const compact = visibleRoles.length>1 ? ' rn-compact' : '';
      const columns = visibleRoles.map(role => {
        const matches = rows?.filter(row=>row.hero.role===role);
        if (matches) tracks = Math.max(tracks,1+Math.max(1,matches.length));
        const cards = matches ? matches.map(renderRow).join('') || '<div class="rn-no-ratings">No data</div>' : '';
        return `<section class="rn-role-list${compact}" data-role="${role}">
          <h3>${role}</h3>${cards}</section>`;
      });
      return `<div class="rn-role-grid" style="--ranks:${tracks}">${columns.join('')}</div>`;
    }

    function synergyMarkup(panel, picks) {
      const [{model,failed,loading}] = panel.entries;
      const date = model && new Date(model.generatedAt).toLocaleDateString('en-US',{
        month:'short',day:'numeric',year:'numeric',timeZone:'UTC'
      });
      const stamp = date ? ' · '+date+' UTC' : '';
      const credit = `<div class="rn-stat-source">Synergies · ${source}${stamp}</div>`;
      let html = '';
      if (failed) html += `<div role="status" class="rn-stat-alert">${model ?
        'Showing saved stats. The latest update failed.' : 'Could not load synergy data.'}
        <button class="btn" type="button" data-stat-action="retry">Retry</button></div>`;
      if (loading) html += '<p class="rn-stat-note" role="status">'+(model?'Updating':'Loading')+' match data…</p>';
      if (!picks.length) return '<div class="rn-stats">'+credit+roleGrid()+'<div class="rn-stat-empty"><strong>Select an ally to begin.</strong>See who pairs well with your team.</div></div>';
      const links = panel.teamUps;
      if (!model) return '<div class="rn-stats">' + credit + html + '</div>';
      const table = model.table;
      const {sort} = panel;
      const {rows} = rank(table,picks,roster,sort);
      const unavailable = picks.filter(name => !table.has(name));
      if (unavailable.length) html += `<div class="rn-stat-alert">No stats for ${esc(unavailable.join(', '))}. Excluded from averages.</div>`;
      if (rows.length) {
        const heading = (key,label) => `<button type="button" data-stat-action="sort" data-sort="${key}"
          aria-label="Sort by ${label}" aria-pressed="${sort===key}">${label}</button>`;
        html += columnLabels(`<span>Teammates · ${rows.filter(r=>visibleRoles.includes(r.hero.role)).length}</span>
          ${heading('rate',picks.length>1?'Avg. WR':'Win rate')}${heading('edge','Advantage')}`,
          picks.length>1 ? 'Each available pair counts equally. Heroes with more pair data rank first.' : '');
        html += roleGrid(rows,(r,i)=>recommendation(panel,r.hero,card(r,i,picks),
          links.filter(link=>!link.active && link.hero===r.hero.name)));
      } else if (!unavailable.length) {
        html += '<div class="rn-stat-empty">No more teammates with published stats for this selection.</div>';
      }
      return '<div class="rn-stats">' + credit + html + '</div>';
    }

    const counterBase = 'https://www.counterwatch.gg/stats/marvel-rivals/counters/';
    const external = (url,label) => `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)} ↗</a>`;
    const rating = n => (n>0?'+':n<0?'−':'') + Math.abs(n).toFixed(Number.isInteger(n*10)?1:2);
    function counterCard(row,idx,picks) {
      const {hero,edge,values} = row;
      const missing = picks.filter(name=>!values.some(p=>p.target.name===name));
      return `<details class="rn-stat-row" data-stat-hero="${esc(hero.name)}">
        <summary>
          <span class="rn-stat-position">${idx+1}</span>${portrait(hero)}
          <span class="rn-stat-name"><strong>${esc(hero.name)}</strong></span>
          <b class="rn-stat-edge ${tone(edge)}">${rating(edge)}</b>
        </summary>
        <div class="rn-stat-breakdown">${values.map(p=>{
          const direction = p.edge>0 ? hero.name+' counters '+p.target.name :
            p.edge<0 ? p.target.name+' counters '+hero.name : hero.name+' is even with '+p.target.name;
          return `<div class="rn-pair-line"><div>${portrait(p.target)}<span>${esc(direction)}</span></div>
            <div>${external(counterBase+heroSlug(p.target.name),'Counterwatch')}</div>
            <b class="${tone(p.edge)}">${rating(p.edge)}</b></div>`;
        }).join('')}
        ${missing.length?'<div class="rn-stat-note">No rating against '+esc(missing.join(', '))+'.</div>':''}</div>
      </details>`;
    }

    function counterMarkup(panel,picks) {
      const {entries} = panel;
      const dates = [...new Set(entries.map(e=>e.model?.updated).filter(Boolean))];
      const url = picks.length===1 ? counterBase+heroSlug(picks[0]) : counterBase.slice(0,-1);
      let html = `<div class="rn-stat-source">Counters · ${external(url,'Counterwatch')}${dates.length?' · '+esc(dates.join(' / ')):''}</div>`;
      if (!picks.length) return html+roleGrid()+`<div class="rn-stat-empty"><strong>Select an enemy to begin.</strong>
        <span>See who counters the enemy team.</span></div>`;
      const failed = picks.filter((_,i)=>entries[i].failed);
      const loading = entries.some(e=>e.loading);
      if (failed.length) html += `<div role="status" class="rn-stat-alert">Could not refresh ratings for ${esc(failed.join(', '))}.
        ${entries.some(e=>e.failed && e.model)?'Showing saved ratings where available. ':''}Missing ratings are excluded.
        <button class="btn" type="button" data-stat-action="retry">Retry</button></div>`;
      if (loading) html += '<p class="rn-stat-note" role="status">Loading counter ratings…</p>';
      if (!entries.some(e=>e.model) || entries.some(e=>e.loading && !e.model)) return html;
      const multi = picks.length>1;
      const rows = rankCounters(entries.map(e=>e.model),roster);
      if (!rows.length) return html+'<div class="rn-stat-empty">No rated heroes for this selection.</div>';
      const count = rows.filter(r=>visibleRoles.includes(r.hero.role)).length;
      const heading = columnLabels(`<span>Counters · ${count}</span><span>${multi?'Avg. rating':'Rating'}</span>`,
        multi ? 'Each enemy counts equally. Incomplete matchups appear last.' : '');
      return html+heading+roleGrid(rows,(row,i)=>recommendation(panel,row.hero,counterCard(row,i,picks)));
    }

    function draw(panel) {
      const {mount,kind,picks,entries,sort,teamUps} = panel;
      const lineup = JSON.stringify(picks);
      const signature = JSON.stringify([lineup,sort,visibleRoles,teamUps,[...panel.notebookHeroes],
        entries.map(e=>[e.time,e.loading,e.failed,!!e.model])]);
      if (panel.last===signature) return;
      // Keep expanded results when a role is temporarily hidden.
      if (panel.lineup!==lineup) {
        panel.open = new Set();
        mount.scrollTop = 0;
      } else {
        for (const el of mount.querySelectorAll('details')) {
          if (el.open) panel.open.add(el.dataset.statHero);
          else panel.open.delete(el.dataset.statHero);
        }
      }
      mount.innerHTML = !visibleRoles.length ? '<div class="rn-stats"><div class="rn-stat-empty">Select a role to see recommendations.</div></div>' :
        kind==='synergy' ? synergyMarkup(panel,picks) : '<div class="rn-stats">'+counterMarkup(panel,picks)+'</div>';
      for (const el of mount.querySelectorAll('details')) {
        if (panel.open.has(el.dataset.statHero)) el.open = true;
      }
      panel.lineup = lineup;
      panel.last = signature;
    }

    function render(mount,names,kind) {
      const panel = panels.get(kind) || setup(mount,kind);
      const picks = panel.picks = [...new Set(names)];
      const synergy = kind==='synergy';
      panel.notebookHeroes = picks.length && notebook.matches ? notebook.matches(kind,picks) : new Set();
      if (synergy) {
        panel.teamUps = picks.length ? teamUpPairs(officialRecords(),picks,roster) : [];
        const partners = new Set(panel.teamUps.flatMap(link=>link.active?[link.hero,link.ally]:[link.hero]));
        for (const card of panel.page.querySelectorAll('.hero-card[data-hero]')) {
          const partner = panel.page.dataset.side!=='enemy' && partners.has(card.dataset.hero);
          card.classList.toggle('rn-teamup-partner',partner);
          if (partner) card.setAttribute('aria-description','Official Team-Up available');
        }
      }
      panel.entries = synergy ? [feedFor(null)] : picks.map(feedFor);
      for (const entry of panel.entries) {
        const age = Date.now()-entry.time;
        if (age >= 7*24*hour) entry.model = null;
        if (picks.length && !entry.loading && !entry.failed && (!entry.model || age >= 4*hour)) load(entry);
      }
      draw(panel);
    }
    return {render};
  };
})();
