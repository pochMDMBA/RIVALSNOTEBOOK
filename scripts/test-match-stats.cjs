// node --test scripts/test-match-stats.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {buildModel,expectation,rank} = require('../rn-match-stats.js');
const handler = require('../api/rivals-stats.js');

const roster = ['Namor','Spider-Man','Hulk','Deadpool V','Dracula'].map(name=>({name}));
const fixture = {
  version:1, generatedAt:1700000000000,
  heroes:[[1,'Namor',.48],[2,'Spider Man',.50],[3,'Hulk',.60],[4,'Deadpool (Vanguard)',.5]],
  counter_tip:[[1,2,.55,400],[2,1,.45,400],[3,2,.60,1000],[4,2,.90,0],[4,3,.45,200]],
  synergy:[[1,2,.55,400],[2,1,.55,400],[3,2,.60,1000],[3,1,.61,1400]]
};
const near = (actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8, actual+' vs '+expected);
test('enemy directions complement, allies are symmetric, small samples shrink',()=>{
  near(expectation(.57,.48,false)+expectation(.48,.57,false),1);
  near(expectation(.57,.48,true),expectation(.48,.57,true));
  const {tables} = buildModel(fixture,roster);
  const a = tables.counter_tip.get('Namor').get('Spider-Man');
  const b = tables.counter_tip.get('Spider-Man').get('Namor');
  near(a.edge,.035);
  near(a.edge,-b.edge);
  assert.equal(a.n,400);
  assert.equal(a.rate,.55);
  assert.equal(tables.counter_tip.get('Deadpool V').size,1);
  assert.ok(!tables.counter_tip.has('Dracula'));
});
test('win rate sorting, team averages, selected duos and missing coverage',()=>{
  const {tables} = buildModel(fixture,roster);
  const order = sort=>rank(tables.counter_tip,['Spider-Man'],roster,'counter_tip',sort).rows;
  assert.equal(order('edge')[0].hero.name,'Namor');
  assert.equal(order('rate')[0].hero.name,'Hulk');
  const {rows,active} = rank(tables.synergy,['Spider-Man','Namor','Dracula'],roster,'synergy','edge');
  assert.equal(active.length,1);
  assert.equal(rows.length,1);
  assert.equal(rows[0].values.length,2);
  near(rows[0].rate,.605);
  assert.deepEqual(rank(tables.counter_tip,['Dracula'],roster,'counter_tip','edge').rows,[]);
  assert.throws(()=>buildModel({...fixture,synergy:[]},roster));
});
test('server fetches only published feeds, strips unrelated fields and rejects mixed seasons',async t=>{
  const res = {
    headers:{}, setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},
    json(body){this.body=body}, end(){}
  };
  const calls = [];
  let mixed = false;
  t.mock.method(global,'fetch',async url=>{
    calls.push(url);
    const baseline = url.endsWith('tier-list.json');
    return {ok:true,json:async()=>({
      season: baseline && mixed ? 22 : 23,generated_at:'2026-12-20T00:00:00Z',
      heroes:baseline ? fixture.heroes.map(([hero_id,name,winrate])=>({hero_id,name,winrate,matches:5000})) :
        [{hero_id:1,vs:[],vs_more:[{opponent_id:2,winrate:.58,matches:520}]}]
    })};
  });
  await handler({method:'POST'},res);
  assert.equal(res.code,405);
  assert.equal(calls.length,0);
  await handler({method:'GET'},res);
  assert.equal(res.code,200);
  assert.equal(calls.length,3);
  assert.ok(calls.every(url=>url.startsWith('https://batru.gg/content/marvel-rivals/hero-')));
  assert.match(res.headers['Cache-Control'],/s-maxage/);
  assert.deepEqual(res.body.synergy,[[1,2,.58,520]]);
  assert.deepEqual(res.body.heroes,fixture.heroes);
  mixed=true;
  t.mock.method(console,'warn',()=>{});
  await handler({method:'GET'},res);
  assert.equal(res.code,503);
  assert.equal(res.headers['Cache-Control'],'no-store');
});

test('switching modes is shared, lazy, persistent, and recoverable on feed failures',async()=>{
  const vm = require('node:vm');
  const fs = require('node:fs');
  const code = fs.readFileSync(require.resolve('../rn-match-stats.js'),'utf8');
  const store = new Map();
  const localStorage = {getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v)};
  function element() {
    const events = {};
    return {setAttribute(){},dataset:{},classList:{toggle(){}}, append(group){this.group=group},
      addEventListener(k,f){events[k]=f},querySelectorAll:()=>[],
      querySelector(){return this},closest(){return this},
      click(target){events.click({target:{closest:()=>({dataset:target})}})}};
  }
  let calls=0, ok=false;
  const context = {localStorage, window:{}, document:{createElement:element},AbortController,
    setTimeout,clearTimeout,fetch:async()=>{calls++;return {ok,json:async()=>fixture}}};
  vm.runInNewContext(code,context);
  const factory = context.window.createRivalsStats;
  const panels = ['counter_tip','synergy'].map(kind=>({kind,bar:{},mount:element()}));
  function render(){
    for (const panel of panels)
      if(!controller.render(panel,['Spider-Man'])) panel.mount.innerHTML='Notebook';
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  let controller=factory(roster,render,String);
  render();
  assert.equal(calls,0);
  panels[0].mount.group.click({rnMode:'stats'});
  await settle();
  assert.equal(calls,1);
  assert.match(panels[1].mount.innerHTML,/Could not load/);
  ok=true;
  panels[0].mount.click({statAction:'retry'});
  await settle();
  for (const p of panels) {
    assert.match(p.mount.innerHTML,/55.0%/);
    assert.match(p.mount.innerHTML,/\+3.5 pp/);
    assert.match(p.mount.innerHTML,/batru.gg/);
    assert.equal(p.bar.hidden,true);
    delete p.stats;
  }
  controller=factory(roster,render,String);
  render();
  assert.match(panels[1].mount.innerHTML,/55.0%/);
  assert.equal(calls,2);
  panels[1].mount.group.click({rnMode:'notebook'});
  for (const p of panels) assert.equal(p.mount.innerHTML,'Notebook');
});
