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
      heroes:[[1,'Hulk',.5],[2,'Namor',.5],[3,'Doctor Strange',.5],[4,'Wolverine',.5],[5,'Captain America',.5]],
      synergy:[[2,1,.57,400],[3,1,.54,400],[4,1,.49,510],[5,1,.50,420],[1,2,.57,400],[3,2,.51,900]]};
    const ratings = {version:1,enemy:'magneto',updated:'Dec 30, 2026',
      ratings:[['captain-america',1.9,770],['the-punisher',-2,1256],['namor',0,88]]};
    await page.route('**/*',route=>{
      const url = new URL(route.request().url());
      if (url.origin!==origin) return route.abort();
      if (url.pathname.startsWith('/api/')) {
        calls.push(url.pathname+url.search);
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
    const checkLayout = async()=>{
      const [a,b] = await Promise.all([ally.boundingBox(),enemy.boundingBox()]);
      assert.ok(a && b && a.width>100 && b.width>100 && a.height>100 && b.height>100);
      assert.ok(a.x+a.width<=b.x && Math.abs(a.y-b.y)<1 && Math.abs(a.width-b.width)<1);
      assert.ok(await draft.evaluate(el=>[el,...el.querySelectorAll('.lineup,.result-scroll,.rn-stats,.rn-stat-row,.rn-teamup-jump,.rn-teamup-ability')]
        .every(item=>item.scrollWidth<=item.clientWidth+1)));
      assert.equal(await draft.locator('.rn-teamup-unrated,.rn-stat-info,.rn-active-duos').count(),0);
      const aligned = await ally.locator('.rn-teamup-jump').evaluateAll(buttons=>buttons.every(button=>{
        const badge = button.querySelector('.rn-teamup-label').getBoundingClientRect();
        const ability = button.querySelector('.rn-teamup-ability').getBoundingClientRect();
        const card = button.closest('.rn-teamup-match').getBoundingClientRect();
        const center = rect=>rect.left + rect.width/2;
        return badge.bottom < ability.top && Math.abs(center(badge)-center(ability))<1 &&
          Math.abs(center(ability)-center(card))<1 && button.offsetHeight>=44;
      }));
      assert.ok(aligned,'Center the Team-Up badge above the ability button');
    };
    assert.ok(await tab('synergiesPage').isVisible());
    assert.deepEqual(await page.locator('.page-nav button').allInnerTexts(),
      ['DRAFT BUILDER','NOTEBOOK','GROUPS','PLAYBOOK']);
    await tab('draftPage').click();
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
    await ally.locator('[data-stat-hero="Namor"] summary').click();
    assert.match(await ally.innerText(),/\+3.5 pp/);
    const allyResults = await ally.innerText();
    assert.deepEqual(calls,['/api/rivals-stats?v=3']);
    // Dragging uses the drop destination, independent of the half where it started.
    await hero('Magneto').dragTo(draft.locator('#draftEnemies'));
    await enemy.locator('[data-stat-hero="Captain America"] summary').click();
    assert.match(await enemy.innerText(),/Captain America counters Magneto/);
    assert.equal(await ally.innerText(),allyResults);
    assert.equal(calls[1],'/api/counter-ratings?hero=magneto');
    const counterResults = await enemy.innerText();
    await ally.locator('[data-sort="rate"]').click();
    assert.equal(await enemy.innerText(),counterResults);
    for (const width of [1440,1280,1024,850,768,390,320]) {
      await page.setViewportSize({width,height:850});
      await checkLayout();
    }
    await page.setViewportSize({width:1440,height:900});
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
    assert.ok(await page.locator('#synergiesPage #allyLineup [data-hero="Magneto"]').isVisible());
    await tab('counterPage').click();
    assert.ok(await page.locator('#counterPage #enemyLineup [data-hero="Magneto"]').isVisible());
    await tab('draftPage').click();
    await tab('notebookPage').click();
    assert.ok(await page.locator('#counterPage').isVisible());
    await tab('draftPage').click();
    await mirrored('Magneto');
    await draft.locator('[data-draft-clear="enemy"]').click();
    assert.equal(await hero('Magneto').getAttribute('data-picked'),'ally');
    await draft.locator('#draftAllies [data-remove="Magneto"]').click();
    const jump = ally.locator('[aria-label*="GAMMA MONSTRO"]');
    assert.match(await jump.innerText(),/GAMMA MONSTRO \(Namor\)/);
    assert.doesNotMatch(await jump.innerText(),/Hulk|WITH/);
    assert.match(await jump.getAttribute('title'),/Hulk/);
    await jump.locator('.rn-teamup-label').click();
    const selected = page.locator('#comboResults .rn-teamup-target');
    await selected.waitFor({state:'visible'});
    assert.equal(await tab('notebookPage').getAttribute('aria-pressed'),'true');
    assert.equal(await tab('synergiesPage').getAttribute('aria-pressed'),'true');
    assert.match(await selected.innerText(),/GAMMA MONSTRO/);
    await selected.locator('button[aria-label="Clear Team-Up highlight"]').click();
    assert.equal(await selected.count(),0);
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
    await page.reload();
    await draft.waitFor({state:'visible'});
    await checkLayout();
    assert.deepEqual(errors,[]);
    console.log('Draft Builder checks passed.');
  } finally {
    await browser.close();
  }
}
checkDraft().catch(error=>{console.error(error);process.exitCode=1});
