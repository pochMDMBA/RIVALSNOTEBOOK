// node --test scripts/test-match-stats.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {buildModel,expectation,rank,buildCounters,rankCounters,heroSlug} = require('../rn-match-stats.js');
const handler = require('../api/rivals-stats.js');

const roster = ['Namor','Spider-Man','Hulk','Deadpool V','Dracula','Captain America','The Punisher','Magneto'].map(name=>({name}));
const fixture = {
  version:2, source:'counterwatch', updated:'Dec 30, 2026',
  heroes:[[1,'namor',.48],[2,'spider-man',.50],[3,'bruce-banner',.60],[4,'deadpool-vanguard',.5]],
  synergy:[[1,2,.525,400,.55],[3,2,.57,1000.25,.60],[3,1,.59,1400,.61]]
};
const near = (actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8, actual+' vs '+expected);
test('allied odds stay symmetric and small samples shrink',()=>{
  near(expectation(.57,.48),expectation(.48,.57));
  const {table} = buildModel(fixture,roster);
  const a = table.get('Namor').get('Spider-Man');
  const b = table.get('Spider-Man').get('Namor');
  near(a.edge,.035);
  near(a.edge,b.edge);
  assert.equal(a.n,400);
  assert.equal(a.rate,.525);
  assert.equal(a.raw,.55);
  assert.equal(table.get('Spider-Man').get('Hulk').n,1000.25);
  assert.throws(()=>buildModel({...fixture,version:1},roster));
  assert.ok(!table.has('Dracula'));
});
test('win rate sorting, team averages, selected duos and missing coverage',()=>{
  const {table} = buildModel(fixture,roster);
  const order = sort=>rank(table,['Spider-Man'],roster,sort).rows;
  assert.equal(order('edge')[0].hero.name,'Namor');
  assert.equal(order('rate')[0].hero.name,'Hulk');
  const {rows,active} = rank(table,['Spider-Man','Namor','Dracula'],roster,'edge');
  assert.equal(active.length,1);
  assert.equal(rows.length,1);
  assert.equal(rows[0].values.length,2);
  near(rows[0].rate,.58);
  assert.deepEqual(rank(table,['Dracula'],roster,'edge').rows,[]);
  assert.throws(()=>buildModel({...fixture,synergy:[]},roster));
});

const magnetic = {version:1,enemy:'magneto',updated:'Dec 30, 2026',
  ratings:[['captain-america',1.9,770],['the-punisher',-2,1256],['magneto',99,90],['namor',0,88]]};
test('positive means the candidate counters the selected enemy in both directions',()=>{
  const mag = buildCounters(magnetic,'Magneto',roster);
  assert.deepEqual(rankCounters([mag],roster).map(r=>[r.hero.name,r.edge]),
    [['Captain America',1.9],['Namor',0],['The Punisher',-2]]);
  const reverse = [['The Punisher',2],['Captain America',-1.9]];
  for (const [name,score] of reverse) {
    const other = buildCounters({version:1,enemy:heroSlug(name),ratings:[['magneto',score,800]]},name,roster);
    assert.equal(other.table.get('Magneto').edge,score);
  }
  assert.throws(()=>buildCounters(magnetic,'The Punisher',roster));
  assert.throws(()=>buildCounters(fixture,'Magneto',roster));
});
test('average available counter ratings equally, full coverage first, never impute a missing pair',()=>{
  const mag = buildCounters(magnetic,'Magneto',roster);
  const namor = buildCounters({version:1,enemy:'namor',
    ratings:[['captain-america',-1,50],['the-punisher',1,550],['bruce-banner',10,800],
      ['deadpool-vanguard',null,100]]},'Namor',roster);
  const rows = rankCounters([mag,namor,null],roster);
  assert.deepEqual(rows.map(r=>[r.hero.name,r.edge,r.values.length]),[
    ['Captain America',.45,2],['The Punisher',-.5,2],['Hulk',10,1],['Namor',0,1]
  ]);
  assert.deepEqual(['Cloak & Dagger','Hulk','Deadpool V','Deadpool D','Deadpool S'].map(heroSlug),
    ['cloak-dagger','bruce-banner','deadpool-vanguard','deadpool-duelist','deadpool-strategist']);
});
test('the duo directory and counter URLs use different Cloak & Dagger slugs',()=>{
  const heroes=[...fixture.heroes,[7,'cloak-and-dagger',.5]];
  const {table}=buildModel({...fixture,heroes,synergy:[[7,1,.54,230.1,.60]]},
    [...roster,{name:'Cloak & Dagger'}]);
  assert.equal(table.get('Namor').get('Cloak & Dagger').rate,.54);
  assert.equal(heroSlug('Cloak & Dagger'),'cloak-dagger');
});

test('read the public Best Duos snapshot once and drop low-weight, duplicate and invalid pairs',async t=>{
  const res = {
    headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},
    json(body){this.body=body},end(){}
  };
  const pair=(hero_id,ally_hero_id,total_matches,win_rate=.55,shrunk_win_rate=.525)=>
    ({hero_id,ally_hero_id,total_matches,win_rate,shrunk_win_rate});
  const data=JSON.stringify({
    directory:fixture.heroes.map(([heroId,canonicalId])=>({heroId,canonicalId})),
    heroOverallWinRates:fixture.heroes.map(([heroId,,shrunkWinRate])=>({heroId,shrunkWinRate})),
    synergies:[pair(1,2,400),pair(2,1,400),pair(2,3,199.99),pair(3,4,200.01),pair(4,1,200),
      pair(3,3,250),pair(1,3,450,-1),pair(0,1,999),pair(1,7,400),pair(2,4,1000,.5,2)]
  });
  const frame=s=>'<script>self.__next_f.push('+JSON.stringify([1,s])+')</script>';
  let html='<p>Last updated <!-- -->Dec 30, 2026</p>'+frame(data.slice(0,37))+frame(data.slice(37));
  const calls=[];
  t.mock.method(global,'fetch',async url=>{
    calls.push(url);
    return {ok:true,text:async()=>html};
  });
  await handler({method:'POST'},res);
  assert.equal(res.code,405);
  assert.equal(calls.length,0);
  await handler({method:'GET'},res);
  assert.equal(res.code,200);
  assert.deepEqual(calls,['https://www.counterwatch.gg/stats/marvel-rivals/best-duos']);
  assert.equal(res.body.source,'counterwatch');
  assert.equal(res.body.updated,'Dec 30, 2026');
  assert.equal(res.body.version,2);
  assert.match(res.headers['Cache-Control'],/s-maxage/);
  assert.deepEqual(res.body.heroes,fixture.heroes);
  assert.deepEqual(res.body.synergy,[[1,2,.525,400,.55],[3,4,.525,200.01,.55],[4,1,.525,200,.55]]);
  html='<p>Missing data</p>';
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
  const calls=[];
  let ok=false;
  const context = {localStorage, window:{}, document:{createElement:element},AbortController,
    setTimeout,clearTimeout,fetch:async url=>{
      calls.push(url);
      const ally=url==='/api/rivals-stats?v=2';
      return {ok:ally||ok,json:async()=>ally?fixture:magnetic};
    }};
  vm.runInNewContext(code,context);
  const factory = context.window.createRivalsStats;
  const panels = ['counter_tip','synergy'].map(kind=>({kind,bar:{},mount:element()}));
  let enemy=[];
  function render(){
    for (const panel of panels)
      if(!controller.render(panel,panel.kind==='synergy'?['Spider-Man']:enemy)) panel.mount.innerHTML='Notebook';
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  let controller=factory(roster,render,String);
  render();
  assert.deepEqual(calls,[]);
  const [counter,synergy] = panels.map(p=>p.mount);
  counter.group.click({rnMode:'stats'});
  await settle();
  assert.deepEqual(calls,['/api/rivals-stats?v=2']);
  assert.match(counter.innerHTML,/Select an enemy/);
  enemy=['Magneto'];
  render();
  await settle();
  assert.equal(calls[1],'/api/counter-ratings?hero=magneto');
  assert.match(counter.innerHTML,/Could not refresh/);
  assert.doesNotMatch(counter.innerHTML,/pp\b|%|batru\.gg/);
  assert.match(synergy.innerHTML,/52\.5%/);
  assert.match(synergy.innerHTML,/\+3.5 pp/);
  assert.match(synergy.innerHTML,/counterwatch\.gg\/stats\/marvel-rivals\/best-duos/);
  assert.match(synergy.innerHTML,/55\.0% raw/);
  assert.match(synergy.innerHTML,/weighted matches/);
  assert.doesNotMatch(synergy.innerHTML,/batru\.gg/);
  for (const panel of panels) {
    assert.match(panel.mount.group.innerHTML,/>Notebook<\/button>/);
    assert.doesNotMatch(panel.mount.group.innerHTML,/Notebook mode/);
  }
  ok=true;
  counter.click({statAction:'retry'});
  await settle();
  assert.match(counter.innerHTML,/Captain America counters Magneto/);
  assert.match(counter.innerHTML,/Magneto counters The Punisher/);
  assert.match(counter.innerHTML,/Unfavorable/);
  assert.match(counter.innerHTML,/1,256 players/);
  assert.match(counter.innerHTML,/\+1\.9/);
  assert.match(counter.innerHTML,/−2\.0/);
  assert.doesNotMatch(counter.innerHTML,/Win rate|%|batru\.gg/);
  for (const p of panels) {
    assert.equal(p.bar.hidden,true);
    delete p.stats;
  }
  controller=factory(roster,render,String);
  render();
  assert.match(counter.innerHTML,/Magneto counters The Punisher/);
  assert.match(synergy.innerHTML,/52\.5%/);
  assert.equal(calls.length,3);
  synergy.group.click({rnMode:'notebook'});
  for (const p of panels) assert.equal(p.mount.innerHTML,'Notebook');
});
