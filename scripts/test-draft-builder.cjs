// Run with Playwright and Chromium available: node scripts/test-draft-builder.cjs
// Only serve the local app and deterministic examples of its two public feeds.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function checkDraft() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
    const errors = [], calls = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(10000);
    const origin = 'http://notebook.test';
    const allyData = {version:1,generatedAt:1700000000000,
      heroes:[[1,'Hulk',.5],[2,'Namor',.5],[3,'Doctor Strange',.5],[4,'Wolverine',.5],[5,'Captain America',.5],[6,'Hela',.5],[7,'Jeff the Land Shark',.5]],
      synergy:[[2,1,.57,400],[3,1,.54,400],[4,1,.49,510],[5,1,.55,10],[1,2,.57,400],[3,2,.51,900],[2,6,.56,500],[6,2,.56,500],[7,1,.56,400]]};
    const ratings = {version:1,enemy:'magneto',updated:'Dec 30, 2026',
      ratings:[['captain-america',1.9,770],['the-punisher',-2,1256],['namor',0,88],['luna-snow',1,500]]};
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      // Serve local portraits so late image failures cannot change the rendered list to initials.
      if (route.request().resourceType()==='image') return route.fulfill({
        contentType:'image/svg+xml',
        body:'<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14" fill="gray"/></svg>'
      });
      if (url.origin!==origin) return route.abort();
      if (url.pathname.startsWith('/api/')) {
        calls.push(url.pathname+url.search);
        if (url.searchParams.get('hero')==='namor') return route.fulfill({json:{
          ...ratings,enemy:'namor',ratings:[['captain-america',-1,50],['the-punisher',1,550],['bruce-banner',10,800]]
        }});
        return route.fulfill({json:url.pathname==='/api/rivals-stats'?allyData:ratings});
      }
      return route.fulfill({path:path.join(__dirname,'..',url.pathname.slice(1)||'index.html')});
    });
    await page.goto(origin);
    await page.waitForFunction(()=>window.__rnV1359SynergyUiLoaded);
    const tab = id=>page.locator('[data-page="'+id+'"]');
    const draft = page.locator('#draftPage');
    const hero = name=>draft.locator('.hero-card[data-hero="'+name+'"]');
    const team = side=>draft.locator('[data-draft-side="'+side+'"]');
    const pick = async(name,half,touch=false)=>{
      const card = hero(name);
      const {width} = await card.boundingBox();
      const position = {x:width*(half==='left' ? .25 : .75),y:24};
      if (touch) await card.tap({position});
      else await card.click({position});
    };
    const tints = name=>hero(name).locator('.hero-portrait').evaluate(p=>
      ['::before','::after'].map(half=>getComputedStyle(p,half).backgroundColor));
    const green = 'rgba(17, 225, 119, 0.24)', red = 'rgba(255, 44, 68, 0.24)';
    const mirrored = async name=>{
      assert.deepEqual(await tints(name),[green,red]);
      for (const side of ['ally','enemy']) {
        assert.equal(await draft.locator('[data-drop-side="'+side+'"] [data-hero="'+name+'"]').count(),1);
      }
    };
    const ally = draft.locator('#draftSynergies'), enemy = draft.locator('#draftCounters');
    const check = (role,side='ally')=>draft.locator('[data-team="'+side+'"]').getByRole('checkbox',{name:role,exact:true});
    const back = page.locator('#rnBack'), forward = page.locator('#rnForward');
    const book = (panel,name)=>panel.getByRole('button',{name:'Open '+name+' in My Notebook',exact:true});
    const history = page.locator('#rnHistory');
    const checkHighlight = async(target,label,hero)=>{
      const banner = target.locator(':scope > .rn-draft-banner');
      assert.equal(await banner.count(),1);
      assert.ok((await banner.innerText()).startsWith(label+' · '+hero));
      assert.ok(await banner.getByRole('button',{name:'Clear '+label+' highlight'}).isVisible());
      assert.ok(await target.evaluate(card=>{
        const style = getComputedStyle(card);
        const header = card.querySelector('.rn-draft-banner');
        return style.backgroundColor==='rgb(21, 59, 52)' && parseFloat(style.borderTopWidth)>=2 &&
          style.boxShadow!=='none' && header.scrollWidth<=header.clientWidth+1 &&
          header.getBoundingClientRect().bottom<=header.nextElementSibling.getBoundingClientRect().top+1;
      }),'Keep the selected entry tinted, outlined and labeled above its content');
    };
    const clearHighlight = async(target,details)=>{
      const key = await target.getAttribute('data-rn-card-key');
      const card = page.locator('main:not(.hidden) [data-rn-card-key="'+key+'"]');
      await target.getByRole('button',{name:'Clear Notebook highlight'}).click();
      assert.equal(await target.count(),0);
      assert.equal(await card.locator('.rn-draft-banner').count(),0);
      assert.ok(await card.locator(details).isVisible(),'Clearing a highlight must leave the note open');
    };
    const checkNavigation = async()=>{
      assert.ok(await history.isVisible());
      assert.ok(await history.evaluate(group=>{
        const box = group.getBoundingClientRect();
        const account = document.querySelector('#rnAuthBtn').getBoundingClientRect();
        const lastTab = document.querySelector('[data-page="playbookPage"]').getBoundingClientRect();
        const panel = document.querySelector('main:not(.hidden)').getBoundingClientRect();
        return box.left>=lastTab.right && box.right<=innerWidth && box.top>=account.bottom && box.bottom<=panel.top;
      }),'Keep Back and Forward under the account, above the panel and clear of the tabs');
    };
    const ranked = panel=>panel.locator('[data-stat-hero]').evaluateAll(rows=>
      rows.map(row=>[row.querySelector('.rn-stat-position').textContent,row.dataset.statHero]));
    const checkLayout = async()=>{
      const [a,b] = await Promise.all([ally.boundingBox(),enemy.boundingBox()]);
      assert.ok(a && b && a.width>100 && b.width>100 && a.height>100 && b.height>100);
      assert.ok(Math.abs(a.width-b.width)<1);
      if (page.viewportSize().width<=710) assert.ok(a.y+a.height<=b.y && a.x===b.x);
      else assert.ok(a.x+a.width<=b.x && Math.abs(a.y-b.y)<1);
      for (const panel of [ally,enemy]) {
        const roles = await panel.evaluate(el=>[...el.closest('.draft-team').querySelectorAll('.draft-roles input:checked')].map(i=>i.value));
        assert.deepEqual(await panel.locator('.rn-role-list h3').allTextContents(),roles);
        assert.ok(await panel.locator('.rn-role-list').evaluateAll(cols=>
          cols.every((col,i)=>col.offsetTop===cols[0].offsetTop && (!i || col.offsetLeft>cols[i-1].offsetLeft))));
        assert.ok(await panel.locator('.rn-role-grid').evaluate(grid=>{
          const tops = new Map();
          for (const card of grid.querySelectorAll('.rn-draft-card')) {
            const rank = card.querySelector('.rn-stat-position').textContent;
            const top = card.getBoundingClientRect().top;
            if (tops.has(rank) && Math.abs(tops.get(rank)-top)>1) return false;
            tops.set(rank,top);
          }
          return true;
        }),'Cards of the same rank must line up across roles');
      }
      assert.ok(await draft.evaluate(el=>[el,...el.querySelectorAll('.draft-roles,.lineup,.result-scroll,.rn-stats,.rn-role-list,.rn-draft-card,.rn-stat-values,.rn-stat-primary,.rn-stat-identity,.rn-draft-actions,.rn-teamup-jump,.rn-teamup-ability')]
        .every(item=>item.scrollWidth<=item.clientWidth+1)));
      assert.equal(await draft.locator('.rn-teamup-unrated,.rn-stat-info,.rn-active-duos').count(),0);
      assert.equal(await draft.locator('details,summary,.rn-stat-breakdown,.rn-pair-line').count(),0);
      assert.ok(await draft.locator('.rn-stat-row').evaluateAll(rows=>rows.every(row=>{
        const compact = !!row.closest('.rn-compact');
        const edge = row.querySelector('.rn-stat-edge').getBoundingClientRect();
        const values = row.querySelector('.rn-stat-values').getBoundingClientRect();
        if (compact && Math.abs(edge.right-values.right)>1) return false;
        const button = row.querySelector('.rn-notebook-jump');
        if (!button) return true;
        if (button.textContent.trim() || !button.querySelector('svg') || !button.title) return false;
        const rect = button.getBoundingClientRect();
        if (compact) {
          const name = row.querySelector('.rn-stat-name').getBoundingClientRect();
          return rect.bottom<=edge.top && Math.abs(rect.right-edge.right)<1 &&
            (rect.left>=name.right || rect.bottom<=name.top);
        }
        const primary = row.querySelector('.rn-stat-rate,.rn-stat-edge').getBoundingClientRect();
        return rect.right<=primary.left && Math.abs(rect.top+rect.height/2-primary.top-primary.height/2)<1;
      })),'Place the book above right-aligned points for multiple roles and left of the primary stat for one role');
      const aligned = await ally.locator('.rn-teamup-match').evaluateAll(cards=>cards.every(card=>{
        const rect = selector=>card.querySelector(selector).getBoundingClientRect();
        const rate = rect('.rn-stat-rate'), edge = rect('.rn-stat-edge');
        const compact = card.closest('.rn-compact');
        const aligned = r=>Math.abs(edge.right-r.right)<1;
        if (card.querySelectorAll('.rn-teamup-label').length!==1) return false;
        const badge = rect('.rn-teamup-label');
        if (!aligned(badge) || badge.top<Math.max(rate.bottom,edge.bottom)) return false;
        let bottom = badge.bottom;
        for (const item of card.querySelectorAll('.rn-teamup-ability')) {
          const link = item.getBoundingClientRect();
          if (!aligned(link) || link.top<=bottom || link.height<20 || (compact && link.height>24)) return false;
          bottom = link.bottom;
        }
        return true;
      }));
      assert.ok(aligned,'Align the right edges of the Team-Up badge and every pairing with Advantage');
    };
    assert.ok(await tab('synergiesPage').isVisible());
    assert.deepEqual(await page.locator('.page-nav .page-tab').allInnerTexts(),
      ['DRAFT BUILDER','NOTEBOOK','GROUPS','PLAYBOOK']);
    await tab('draftPage').click();
    assert.equal(await draft.getByText('All Roles',{exact:true}).count(),0);
    assert.equal(await draft.locator('.picker input[type="checkbox"]').count(),0);
    assert.equal(await draft.locator('.draft-team .draft-roles input:checked').count(),6);
    assert.ok(await history.isHidden());
    const tabColors = await page.locator('.page-nav .page-tab').evaluateAll(tabs=>tabs.map(tab=>getComputedStyle(tab).backgroundImage));
    assert.notEqual(tabColors[0],tabColors[1]);
    await page.evaluate(()=>{
      state.counterTips.push({id:'tip-draft-test',hero:'Captain America',against:'Magneto',
        tier:'hard',reason:'Test shield timing',votes:0});
      state.counterTips.push({id:'tip-other-enemy',hero:'Luna Snow',against:'Hulk',
        tier:'soft',reason:'Different matchup',votes:0});
      state.combos.push({id:'combo-draft-test',a:'Jeff the Land Shark',b:'Hulk',
        strength:'strong',reason:'Test synergy note',votes:0});
    });
    assert.equal(await tab('counterPage').isVisible(),false);
    assert.equal(await draft.locator('select,[data-stat-filter]').count(),0);
    assert.deepEqual(calls,[]);
    await checkLayout();
    const search = draft.locator('input[type="search"]');
    await search.fill('Hulk');
    assert.equal(await draft.locator('.hero-card').count(),1);
    assert.equal(await draft.getAttribute('data-side'),'split');
    await pick('Hulk','left');
    assert.equal((await tints('Hulk'))[0],green);
    assert.match(await team('ally').innerText(),/1 \/ 6/);
    await search.fill('');
    await ally.locator('[data-stat-hero="Namor"] .rn-stat-name').click();
    assert.match(await ally.innerText(),/\+3.5 pp/);
    const allyResults = await ally.innerText();
    assert.deepEqual(calls,['/api/rivals-stats?v=3']);
    // Dragging uses the drop destination, independent of the half where it started.
    await hero('Magneto').dragTo(draft.locator('#draftEnemies'));
    await enemy.locator('[data-stat-hero="Captain America"] .rn-stat-name').click();
    assert.match(await enemy.innerText(),/\+1\.9/);
    assert.ok(await history.isHidden());
    assert.equal(await ally.innerText(),allyResults);
    assert.equal(calls[1],'/api/counter-ratings?hero=magneto');
    assert.doesNotMatch(await enemy.innerHTML(),/players|player count|1,256/i);
    const vanguard = ally.locator('[data-role="Vanguard"]');
    assert.deepEqual(await ranked(vanguard),[['1','Doctor Strange'],['2','Captain America']]);
    assert.deepEqual(await ranked(ally.locator('[data-role="Strategist"]')),[['1','Jeff the Land Shark']]);
    assert.deepEqual(await ranked(enemy.locator('[data-role="Duelist"]')),[['1','Namor'],['2','The Punisher']]);
    const counterResults = await enemy.innerText();
    await ally.locator('[data-sort="rate"]').click();
    assert.deepEqual(await ranked(vanguard),[['1','Captain America'],['2','Doctor Strange']]);
    assert.equal(await enemy.innerText(),counterResults);
    assert.doesNotMatch(await enemy.innerText(),/favorable|players|\bEven\b/i);
    assert.equal(await book(enemy,'Luna Snow').count(),0);
    for (const columns of [3,2,1]) {
      if (columns!==3) {
        const role = columns===2 ? 'Strategist' : 'Duelist';
        await check(role).uncheck();
        assert.equal(await enemy.locator('.rn-role-list').count(),columns+1);
        await check(role,'enemy').uncheck();
      }
      assert.equal(await ally.locator('.rn-role-list').count(),columns);
      assert.deepEqual(await ranked(vanguard),[['1','Captain America'],['2','Doctor Strange']]);
      for (const width of [1440,1280,1024,850,768,390,320]) {
        await page.setViewportSize({width,height:850});
        await checkLayout();
      }
    }
    await check('Vanguard').uncheck();
    assert.equal(await ally.locator('.rn-role-list').count(),0);
    assert.equal(await enemy.locator('.rn-role-list').count(),1);
    assert.match(await ally.innerText(),/Select a role/);
    await check('Vanguard').tap();
    await check('Duelist').check();
    await check('Strategist').check();
    await check('Vanguard','enemy').uncheck();
    assert.match(await enemy.innerText(),/Select a role/);
    assert.equal(await ally.locator('.rn-role-list').count(),3);
    for (const role of ['Vanguard','Duelist','Strategist']) await check(role,'enemy').check();
    assert.ok(await history.isHidden());
    assert.equal(await ally.locator('[data-sort="rate"]').getAttribute('aria-pressed'),'true');
    assert.equal(await draft.locator('.team-slot.filled').count(),2);
    assert.equal(calls.length,2);
    await page.setViewportSize({width:1440,height:900});
    await book(enemy,'Captain America').click();
    const counterTarget = page.locator('#counterResults .rn-notebook-target');
    await counterTarget.waitFor({state:'visible'});
    assert.match(await counterTarget.innerText(),/Test shield timing/);
    assert.ok(await back.isEnabled() && await forward.isDisabled());
    for (const width of [1440,850,768,390,320]) {
      await page.setViewportSize({width,height:850});
      await checkNavigation();
      await checkHighlight(counterTarget,'Notebook','Captain America');
    }
    await page.setViewportSize({width:1440,height:900});
    await page.locator('#counterPage .rn-counter-hide-all').click();
    assert.ok(await counterTarget.locator('.counter-card-body').isHidden());
    await back.click();
    assert.ok(await draft.isVisible());
    assert.ok(await forward.isEnabled() && await back.isDisabled());
    await checkNavigation();
    await forward.click();
    await counterTarget.waitFor({state:'visible'});
    assert.ok(await counterTarget.locator('.counter-card-body').isVisible());
    await checkHighlight(counterTarget,'Notebook','Captain America');
    await clearHighlight(counterTarget,'.counter-card-body');
    await back.click();
    await book(ally,'Jeff the Land Shark').click();
    assert.ok(await forward.isDisabled());
    const synergyTarget = page.locator('#comboResults .rn-notebook-target');
    await synergyTarget.waitFor({state:'visible'});
    assert.match(await synergyTarget.innerText(),/Test synergy note/);
    await checkHighlight(synergyTarget,'Notebook','Jeff the Land Shark');
    await page.locator('#synergiesPage .rn-synergy-hide-all').click();
    assert.ok(await synergyTarget.locator('.rn-synergy-team-list').isHidden());
    await back.click();
    await forward.click();
    await synergyTarget.waitFor({state:'visible'});
    assert.ok(await synergyTarget.locator('.rn-synergy-team-list').isVisible());
    assert.ok(await page.locator('#comboResults [data-suggestion-hero="Namor"] .rn-synergy-team-list').isHidden());
    await checkHighlight(synergyTarget,'Notebook','Jeff the Land Shark');
    await clearHighlight(synergyTarget,'.rn-synergy-team-list');
    await back.click();
    assert.equal(await draft.locator('.team-slot.filled').count(),2);
    assert.equal(await ally.locator('[data-sort="rate"]').getAttribute('aria-pressed'),'true');
    await pick('Namor','left');
    assert.doesNotMatch(await draft.innerText(),/Selected duos?|How to read/i);
    assert.equal(await ally.locator('[data-stat-hero="Namor"]').count(),0);
    assert.match(await ally.innerText(),/Doctor Strange/);
    const starts = await Promise.all([ally,enemy].map(panel=>panel.locator('.rn-stat-labels').first()
      .evaluate(labels=>labels.nextElementSibling.getBoundingClientRect().top)));
    assert.ok(Math.abs(starts[0]-starts[1])<1,'Align the first results with multiple heroes selected');
    await checkLayout();
    await draft.locator('[data-draft-clear="ally"]').click();
    assert.equal(await enemy.innerText(),counterResults);
    assert.match(await ally.innerText(),/Select an ally/);
    await pick('Hulk','left');
    await draft.locator('#draftEnemies [data-remove="Magneto"]').click();
    assert.match(await enemy.innerText(),/Select an enemy/);
    await pick('Magneto','right');
    assert.equal((await tints('Magneto'))[1],red);
    const magnetoCounters = await enemy.innerText();
    await pick('Magneto','left');
    await mirrored('Magneto');
    assert.equal(await hero('Magneto').locator('[aria-pressed="true"]').count(),2);
    assert.match(await team('ally').innerText(),/2 \/ 6/);
    assert.match(await team('enemy').innerText(),/1 \/ 6/);
    assert.equal(await enemy.innerText(),magnetoCounters);
    await pick('Magneto','left');
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'enemy');
    assert.equal(await enemy.innerText(),magnetoCounters);
    assert.equal((await tints('Magneto'))[1],red);
    await pick('Magneto','right');
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'');
    // Each whole-card team button and each split touch target changes only its own team.
    await page.setViewportSize({width:390,height:844});
    await team('ally').tap();
    await pick('Magneto','right',true);
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'ally');
    const alliesBeforeMirror = await ally.innerText();
    await team('enemy').tap();
    await pick('Magneto','left',true);
    await mirrored('Magneto');
    assert.equal(await ally.innerText(),alliesBeforeMirror);
    await team('enemy').tap();
    assert.equal(await draft.getAttribute('data-side'),'split');
    await pick('Magneto','right',true);
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'ally');
    assert.equal((await tints('Magneto'))[0],green);
    assert.equal(await ally.innerText(),alliesBeforeMirror);
    await pick('Magneto','right',true);
    await mirrored('Magneto');
    await pick('Magneto','left',true);
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'enemy');
    await page.setViewportSize({width:1440,height:900});
    assert.equal(calls.length,2);
    await hero('Magneto').dragTo(draft.locator('#draftAllies'));
    await mirrored('Magneto');
    await tab('notebookPage').click();
    await checkNavigation();
    assert.ok(await page.locator('#synergiesPage #allyLineup [data-hero="Magneto"]').isVisible());
    await tab('counterPage').click();
    assert.ok(await page.locator('#counterPage #enemyLineup [data-hero="Magneto"]').isVisible());
    await tab('draftPage').click();
    assert.ok(await history.isHidden());
    await tab('notebookPage').click();
    assert.ok(await page.locator('#counterPage').isVisible());
    await tab('draftPage').click();
    await mirrored('Magneto');
    await pick('Namor','right');
    await enemy.locator('[data-stat-hero="Hulk"]').waitFor();
    assert.deepEqual(await ranked(enemy.locator('[data-role="Vanguard"]')),[['1','Captain America'],['2','Hulk']]);
    assert.doesNotMatch(await enemy.innerText(),/\d+\s*\/\s*\d+|pairs|favorable/i);
    assert.match(await enemy.innerText(),/\+0\.45/);
    assert.equal(await enemy.locator('summary,details').count(),0);
    await draft.locator('[data-draft-clear="enemy"]').click();
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'ally');
    await draft.locator('#draftAllies [data-remove="Magneto"]').click();
    const jump = ally.locator('[aria-label*="Hulk + Namor"]');
    assert.doesNotMatch(await jump.innerText(),/Hulk|Namor|WITH|GAMMA MONSTRO/);
    assert.match(await jump.getAttribute('title'),/Hulk → Namor/);
    await jump.locator('.rn-teamup-label').click();
    const selected = page.locator('#comboResults .rn-teamup-target');
    await selected.waitFor({state:'visible'});
    assert.equal(await tab('notebookPage').getAttribute('aria-pressed'),'true');
    assert.equal(await tab('synergiesPage').getAttribute('aria-pressed'),'true');
    assert.match(await selected.innerText(),/GAMMA MONSTRO/);
    await checkHighlight(selected,'Team-Up','Namor');
    await checkNavigation();
    await back.click();
    assert.ok(await draft.isVisible());
    await forward.click();
    await selected.waitFor({state:'visible'});
    await selected.locator('button[aria-label="Clear Team-Up highlight"]').click();
    assert.equal(await selected.count(),0);
    await tab('draftPage').click();
    await pick('Hela','left');
    const namor = ally.locator('.rn-teamup-match').filter({has:page.locator('[data-stat-hero="Namor"]')});
    assert.equal(await namor.locator('.rn-teamup-label').count(),1);
    assert.equal(await namor.locator('.rn-teamup-jump').count(),2);
    assert.doesNotMatch(await namor.innerText(),/GAMMA MONSTRO|DEEP WRATH/);
    await checkLayout();
    await page.setViewportSize({width:390,height:844});
    await checkLayout();
    for (const [partner,recipient,skill] of [['Hela','Hela','DEEP WRATH'],['Hulk','Namor','GAMMA MONSTRO']]) {
      const row = namor.locator('[aria-label*="'+partner+' + Namor"]');
      const left = partner===recipient;
      assert.equal(await row.locator('.rn-teamup-ability').getAttribute('data-benefit'),left?'left':'right');
      const portraits = await row.locator('.rn-teamup-avatar img').evaluateAll(images=>images.map(img=>img.src));
      const rosterImage = name=>hero(name).locator('.hero-portrait img').first().evaluate(img=>img.src);
      assert.deepEqual(portraits,[await rosterImage(partner),await rosterImage('Namor')]);
      assert.equal(await row.locator('.rn-teamup-arrow').evaluate(el=>getComputedStyle(el).transform!=='none'),left);
      assert.ok((await row.getAttribute('title')).startsWith(partner+(left?' ← ':' → ')+'Namor'));
      await row.tap();
      await selected.waitFor({state:'visible'});
      assert.ok((await selected.innerText()).includes(skill+' ('+recipient+')'));
      await tab('draftPage').click();
    }
    await page.setViewportSize({width:1440,height:900});
    await tab('groupsPage').click();
    assert.ok(await page.locator('#groupsPage').isVisible());
    await tab('draftPage').click();
    await page.locator('#resetTeamsBtn').click();
    assert.equal(await draft.locator('.team-slot.filled').count(),0);
    const keyboard = hero('Hulk').locator('[data-pick="ally"]');
    await keyboard.press('Enter');
    assert.equal(await keyboard.getAttribute('aria-pressed'),'true');
    assert.ok(await keyboard.evaluate(el=>document.activeElement===el));
    await keyboard.press('Space');
    assert.equal(await keyboard.getAttribute('aria-pressed'),'false');
    await check('Vanguard').uncheck();
    await check('Duelist','enemy').uncheck();
    await page.reload();
    await draft.waitFor({state:'visible'});
    assert.equal(await check('Vanguard').isChecked(),false);
    assert.ok(await check('Vanguard','enemy').isChecked());
    assert.ok(await check('Duelist').isChecked());
    assert.equal(await check('Duelist','enemy').isChecked(),false);
    assert.ok(await history.isHidden());
    await checkLayout();
    assert.deepEqual(errors,[]);
    console.log('Draft Builder checks passed.');
  } finally {
    await browser.close();
  }
}
checkDraft().catch(error=>{console.error(error);process.exitCode=1});
