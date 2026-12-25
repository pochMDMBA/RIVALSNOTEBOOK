// Run with Playwright and Chromium available: node scripts/test-notebook-cards.cjs
// All requests stay local. These fixtures never read or write a real notebook.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

async function testCards() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: {width: 1440, height: 960} });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(6000);
    await page.addInitScript(() => {
      localStorage.setItem('rnCardLayout:synergy','rule');
      localStorage.setItem('rnCardLayout:counter_tip','individual');
    });
    const origin = 'http://notebook.test';
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      const file = url.pathname.slice(1) || 'index.html';
      return route.fulfill({path: path.join(__dirname, '..', file)});
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.__rnV1359SynergyUiLoaded);
    const synergies = page.locator('#synergiesPage');
    const counters = page.locator('#counterPage');
    const counts = panel => panel.locator('.rn-count-toggle input');
    const badge = (panel,name) => panel.locator('.hero-card[data-hero="' + name + '"] .rn-hero-count');
    const total = async (panel,name) => Number(await badge(panel,name).textContent());
    async function checkSearch(panel) {
      const input = panel.locator('.rn-roster-tools input[type="search"]');
      const all = await panel.locator('.hero-card').count();
      assert.ok(all > 40);
      assert.equal(await input.evaluate(field => field.form.autocomplete),'off');
      await input.fill('Hulk');
      await input.press('Enter');
      assert.equal(await panel.locator('.hero-card').count(),1);
      assert.equal(await badge(panel,'Hulk').isVisible(),true);
      await input.fill('autofilled@example.test');
      assert.equal(await input.inputValue(),'');
      assert.equal(await panel.locator('.rn-hero-count').count(),all);
      await input.evaluate(field => {
        field.value = 'restored@example.test';
        window.dispatchEvent(new Event('pageshow'));
      });
      assert.equal(await input.inputValue(),'');
      assert.equal(await panel.locator('.hero-card').count(),all);
    }
    const ally = name => synergies.locator('#synergyRosterGrid [data-hero="' + name + '"]').click();
    const suggestion = name => synergies.locator('[data-suggestion-hero="' + name + '"]');
    const active = synergies.locator('[data-suggestion-hero].rn-interaction-active');
    const strange = 'Doctor Strange';
    const invisible = 'Invisible Woman';

    for (const panel of [synergies,counters]) {
      const first = panel.locator('.rn-notebook-tabs button').first();
      assert.equal(await first.getAttribute('data-rn-notebook-view'),'mine');
      assert.equal(await first.getAttribute('aria-selected'),'true');
      assert.equal(await panel.locator('.rn-notebook-inline-head select').count(),0);
      assert.equal(await counts(panel).isChecked(),false);
      assert.equal(await panel.locator('.rn-hero-count').count(),0);
    }
    await page.click('[data-page="synergiesPage"]');
    await counts(synergies).check();
    await checkSearch(synergies);
    const officialCount = await total(synergies,strange);
    assert.ok(officialCount > 0);
    await ally(strange);
    assert.equal(await synergies.locator('[data-suggestion-hero]').count(),officialCount);
    assert.equal(await suggestion(invisible).count(),1);
    assert.equal(await active.count(),0);
    await ally(invisible);
    for (const [hero,partner] of [[strange,invisible],[invisible,strange]]) {
      const card = suggestion(hero);
      assert.equal(await card.locator('.rn-active-badge').isVisible(),true);
      assert.equal(await card.locator('.rn-synergy-team-name').textContent(),partner);
      assert.equal(await card.locator('.rn-synergy-total-points strong').textContent(),'100');
      assert.equal(await card.locator('.rn-official-teamup-entry').count(),1);
    }
    await ally(strange);
    assert.equal(await active.count(),0);
    assert.equal(await suggestion(strange).count(),1);
    await ally(strange);
    assert.equal(await active.count(),2);
    await synergies.locator('#rnIncludeOfficialTeamups').uncheck();
    assert.equal(await active.count(),0);
    assert.equal(await total(synergies,strange),0);

    await page.evaluate(() => {
      state.groups = [{id:'front',name:'Frontline',members:['Doctor Strange','Hulk']}];
      const rule = {
        sourceType:'group', sourceValue:'front', targetType:'hero',
        reason:'Shared explanation', votesByPair:{}, myVotesByPair:{}, excludedPairs:[]
      };
      state.comboRules = [{...rule,id:'support',targetValue:'Invisible Woman',strength:'strong'}];
      state.groupRules = [{...rule,id:'enemy',targetValue:'Mantis',tier:'hard'}];
      state.counterTips = [{id:'tip-test',hero:'Hulk',against:'Mantis',reason:'Individual note',tier:'hard',votes:0}];
      state.combos = state.combos.filter(row => row.official);
      state.enemy = ['Mantis'];
      render();
    });
    assert.equal(await total(synergies,invisible),2);
    assert.equal(await total(synergies,strange),1);
    assert.equal(await active.count(),2);
    await synergies.locator('#rnIncludeGroupSynergyRules').uncheck();
    assert.equal(await total(synergies,invisible),0);
    assert.equal(await active.count(),0);
    await synergies.locator('#rnIncludeOfficialTeamups').check();
    assert.equal(await total(synergies,strange),officialCount);
    await synergies.locator('#rnIncludeGroupSynergyRules').check();
    // Doctor Strange + Invisible Woman is both a team-up and a group match.
    assert.equal(await total(synergies,strange),officialCount);
    assert.equal(await suggestion(strange).count(),1);

    await page.click('[data-page="counterPage"]');
    assert.equal(await counts(counters).isChecked(),true);
    await checkSearch(counters);
    assert.equal(await total(counters,'Mantis'),2);
    assert.equal(await total(counters,'Hulk'),0);
    const hulk = counters.locator('[data-counter-suggestion="Hulk"]');
    assert.equal(await hulk.count(),1);
    assert.equal(await hulk.locator('.rn-active-badge').count(),0);
    assert.equal(await counters.locator('[data-counter-suggestion="Doctor Strange"].rn-interaction-active').count(),1);
    await counters.locator('#rnIncludeGroupCounterRules').uncheck();
    assert.equal(await total(counters,'Mantis'),1);
    assert.equal(await counters.locator('[data-counter-suggestion]').count(),1);
    await counters.locator('#rnIncludeGroupCounterRules').check();
    assert.equal(await total(counters,'Mantis'),2);
    await page.evaluate(() => {
      state.groupRules[0].excludedPairs = [pairKey('Doctor Strange','Mantis')];
      state.enemy = [];
      render();
    });
    assert.equal(await total(counters,'Mantis'),1);

    // A shared notebook has its own pool, even without a selected hero.
    await page.evaluate(() => {
      window.__rnCommunityMatchupsApi = {
        isConfigured:() => true,
        load:async kind => ({data:kind === 'synergy' ? [] : [
          {id:'public-1',payload:{hero:'Hulk',against:'Thor',tier:'hard',reason:'First'}},
          {id:'public-2',payload:{hero:'Hulk',against:'Thor',tier:'hard',reason:'Second'}}
        ]})
      };
      window.dispatchEvent(new Event('rn-community-matchups-changed'));
    });
    await counters.locator('[data-rn-notebook-view="community"]').click();
    assert.equal(await total(counters,'Mantis'),0);
    assert.equal(await total(counters,'Thor'),1);
    await counters.locator('[data-rn-notebook-view="mine"]').click();
    assert.equal(await total(counters,'Mantis'),1);
    await page.reload();
    await page.waitForFunction(() => window.__rnV1359SynergyUiLoaded);
    assert.equal(await counts(synergies).isChecked(),true);
    assert.equal(await counts(counters).isChecked(),true);
    await page.click('[data-page="counterPage"]');
    await counts(counters).uncheck();
    assert.equal(await page.locator('.rn-hero-count').count(),0);
    assert.equal(await counts(synergies).isChecked(),false);
    assert.deepEqual(errors,[]);
    console.log('Notebook card checks passed.');
  } finally {
    await browser.close();
  }
}
testCards().catch(error => { console.error(error); process.exitCode = 1; });
