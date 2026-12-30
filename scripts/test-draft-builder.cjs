// Run with Playwright and Chromium available: node scripts/test-draft-builder.cjs
// Only serve the local app and deterministic examples of its two public feeds.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function checkDraft() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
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
    const ally = draft.locator('#draftSynergies'), enemy = draft.locator('#draftCounters');
    const checkLayout = async()=>{
      const [a,b] = await Promise.all([ally.boundingBox(),enemy.boundingBox()]);
      assert.ok(a && b && a.width>100 && b.width>100 && a.height>100 && b.height>100);
      assert.ok(a.x+a.width<=b.x && Math.abs(a.y-b.y)<1 && Math.abs(a.width-b.width)<1);
      assert.ok(await draft.evaluate(el=>[el,...el.querySelectorAll('.lineup,.result-scroll,.rn-stats,.rn-stat-row,.rn-teamup-jump')]
        .every(item=>item.scrollWidth<=item.clientWidth+1)));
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
    await hero('Hulk').click();
    await search.fill('');
    await ally.locator('[data-stat-hero="Namor"] summary').click();
    assert.match(await ally.innerText(),/\+3.5 pp/);
    const allyResults = await ally.innerText();
    assert.deepEqual(calls,['/api/rivals-stats?v=3']);
    // Drag to the opposing team without changing the roster's click destination.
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
    await draft.locator('[data-draft-clear="ally"]').click();
    assert.equal(await enemy.innerText(),counterResults);
    assert.match(await ally.innerText(),/Select an ally/);
    await hero('Hulk').click();
    await draft.locator('[data-draft-side="enemy"]').click();
    await draft.locator('#draftEnemies [data-remove="Magneto"]').click();
    assert.match(await enemy.innerText(),/Select an enemy/);
    await hero('Magneto').click();
    assert.equal(calls.length,2);
    await tab('notebookPage').click();
    await tab('counterPage').click();
    assert.ok(await page.locator('#counterPage #enemyLineup [data-hero="Magneto"]').isVisible());
    await tab('draftPage').click();
    await tab('notebookPage').click();
    assert.ok(await page.locator('#counterPage').isVisible());
    await tab('draftPage').click();
    await ally.locator('[aria-label*="GAMMA MONSTRO"]').click();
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
