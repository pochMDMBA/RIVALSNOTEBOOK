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
    const layout = panel => panel.locator('.rn-card-layout select');
    const ally = name => synergies.locator('#synergyRosterGrid [data-hero="' + name + '"]').click();
    const suggestion = name => synergies.locator('[data-suggestion-hero="' + name + '"]');
    const active = synergies.locator('[data-suggestion-hero].rn-interaction-active');
    const strange = 'Doctor Strange';
    const invisible = 'Invisible Woman';

    for (const panel of [synergies,counters]) {
      const first = panel.locator('.rn-notebook-tabs button').first();
      assert.equal(await first.getAttribute('data-rn-notebook-view'),'mine');
      assert.equal(await first.getAttribute('aria-selected'),'true');
    }
    await page.click('[data-page="synergiesPage"]');
    await ally(strange);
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

    await page.evaluate(() => {
      state.groups = [{id:'front',name:'Frontline',members:['Doctor Strange','Hulk']}];
      const rule = {
        sourceType:'group', sourceValue:'front', targetType:'hero',
        reason:'Shared explanation', votesByPair:{}, myVotesByPair:{}, excludedPairs:[]
      };
      state.comboRules = [{...rule,id:'support',targetValue:'Invisible Woman',strength:'strong'}];
      state.groupRules = [{...rule,id:'enemy',targetValue:'Mantis',tier:'hard'}];
      state.counterTips.push({id:'tip-test',hero:'Hulk',against:'Mantis',reason:'Individual note',tier:'hard',votes:0});
      state.enemy = ['Mantis'];
      render();
    });
    await layout(synergies).selectOption('rule');
    assert.equal(await synergies.locator('.rn-rule-result').count(),1);
    assert.equal(await synergies.locator('.rn-rule-match').count(),2);
    assert.equal(await synergies.locator('.rn-rule-match.rn-interaction-active').count(),1);
    await synergies.locator('#rnIncludeGroupSynergyRules').uncheck();
    assert.equal(await synergies.locator('.rn-rule-result').count(),0);
    await synergies.locator('#rnIncludeGroupSynergyRules').check();

    await page.click('[data-page="counterPage"]');
    const hulk = counters.locator('[data-counter-suggestion="Hulk"]');
    assert.equal(await hulk.count(),1);
    assert.equal(await hulk.locator('.rn-active-badge').count(),0);
    assert.equal(await counters.locator('[data-counter-suggestion="Doctor Strange"].rn-interaction-active').count(),1);
    await layout(counters).selectOption('individual');
    assert.equal(await hulk.count(),2);
    await layout(counters).selectOption('rule');
    assert.equal(await counters.locator('.rn-rule-result').count(),1);
    assert.equal(await counters.locator('.rn-rule-match.rn-interaction-active').count(),1);
    assert.equal(await hulk.count(),1);
    await layout(counters).selectOption('individual');
    await page.reload();
    assert.equal(await layout(synergies).inputValue(),'rule');
    assert.equal(await layout(counters).inputValue(),'individual');
    assert.deepEqual(errors,[]);
    console.log('Notebook card checks passed.');
  } finally {
    await browser.close();
  }
}
testCards().catch(error => { console.error(error); process.exitCode = 1; });
