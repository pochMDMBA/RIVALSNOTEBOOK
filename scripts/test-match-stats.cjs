// node --test scripts/test-match-stats.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {buildModel,expectation,rank,buildCounters,rankCounters,heroSlug,teamUpPairs} = require('../rn-match-stats.js');
const handler = require('../api/rivals-stats.js');

const roster = ['Namor','Spider-Man','Hulk','Deadpool V','Dracula','Captain America','The Punisher','Magneto'].map(name=>({name}));
const fixture = {
  version:1, generatedAt:1700000000000,
  heroes:[[1,'Namor',.48],[2,'Spider Man',.50],[3,'Hulk',.60],[4,'Deadpool (Vanguard)',.5]],
  synergy:[[1,2,.55,400],[2,1,.55,400],[3,2,.60,1000],[3,1,.61,1400]]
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
  assert.equal(a.rate,.55);
  assert.ok(!table.has('Dracula'));
});
test('win rate sorting and team averages exclude selected heroes and missing coverage',()=>{
  const {table} = buildModel(fixture,roster);
  const order = sort=>rank(table,['Spider-Man'],roster,sort).rows;
  assert.equal(order('edge')[0].hero.name,'Namor');
  assert.equal(order('rate')[0].hero.name,'Hulk');
  const {rows} = rank(table,['Spider-Man','Namor','Dracula'],roster,'edge');
  assert.deepEqual(rows.map(r=>r.hero.name),['Hulk']);
  assert.equal(rows.length,1);
  assert.equal(rows[0].values.length,2);
  near(rows[0].rate,.605);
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
test('Synergies reject a previous Counterwatch snapshot and keep Batru match counts',()=>{
  assert.throws(()=>buildModel({...fixture,source:'counterwatch',version:2},roster));
  const {table}=buildModel({...fixture,synergy:[[1,2,.63,125]]},roster);
  assert.equal(table.get('Namor').get('Spider-Man').n,125);
  assert.ok(!table.has('Spider-Man'));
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
  assert.equal(calls.length,2);
  assert.ok(!calls.some(url=>url.includes('counters')));
  assert.ok(!res.body.counter_tip);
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

test('official Team-Ups follow the selected ally in either direction and do not require stats',()=>{
  const records = [
    {a:'Hulk',b:'Namor',id:'a'}, {a:'Spider-Man',b:'Hulk',id:'b'},
    {a:'Dracula',b:'Namor',id:'c'}, {a:'Hulk',b:'Unknown',id:'d'}
  ];
  const links = picks => teamUpPairs(records,picks,roster);
  assert.deepEqual(links([]),[]);
  assert.deepEqual(links(['Namor','Spider-Man']).map(({hero,ally,id})=>[hero,ally,id]),[
    ['Hulk','Namor','a'],['Hulk','Spider-Man','b'],['Dracula','Namor','c']
  ]);
  assert.deepEqual(links(['Hulk']).map(p=>p.hero),['Namor','Spider-Man']);
  const active = links(['Namor','Hulk']).filter(p=>p.active);
  assert.equal(active.length,1);
  assert.deepEqual(active,links(['Hulk','Namor']).filter(p=>p.active));
  assert.equal(active[0].hero,'Hulk');
});

test('Team-Up links use the Notebook ability owner in both selection directions',()=>{
  const vm = require('node:vm');
  const fs = require('node:fs');
  const heroes=['Hulk','Captain America','Doctor Strange','Deadpool D','Hela'].map(name=>({name}));
  const state={combos:[
    {id:'r11-b01',a:'Hulk',b:'Captain America',official:true},
    {id:'r11-b09',a:'Hulk',b:'Doctor Strange',official:true},
    {id:'legacy',a:'Hela',b:'Deadpool D',official:true},
    {id:'custom',a:'Doctor Strange',b:'Hulk',official:false}
  ]};
  let getRecords;
  const window={addEventListener(){},setTimeout(){},
    createRivalsStats(_roster,_redraw,_esc,records){getRecords=records}};
  const script=fs.readFileSync(require.resolve('../rn-v1384-notebook-community-matchups.js'),'utf8');
  vm.runInNewContext(script,{window,state,HEROES:heroes});
  const links = picks=>teamUpPairs(getRecords(),picks,heroes);
  assert.deepEqual(links(['Hulk']).map(x=>x.beneficiary),['Hulk','Doctor Strange']);
  assert.equal(links(['Captain America'])[0].beneficiary,'Hulk');
  assert.equal(links(['Hulk','Doctor Strange']).find(x=>x.active).beneficiary,'Doctor Strange');
  assert.equal(links(['Hela'])[0].beneficiary,'Deadpool D');
});

test('draft lists load independently, retry separately and restore saved feeds',async()=>{
  const vm = require('node:vm');
  const fs = require('node:fs');
  const code = fs.readFileSync(require.resolve('../rn-match-stats.js'),'utf8');
  const store = new Map();
  const localStorage = {getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v)};
  function element() {
    const events = {};
    return {dataset:{},classList:{contains:()=>false},
      addEventListener(k,f){events[k]=f},querySelectorAll:()=>[],
      querySelector:()=>null,closest(){return this},
      click(target){events.click({target:{closest:()=>({dataset:target})}})}};
  }
  const calls=[];
  let ok=false;
  const context = {localStorage, window:{},document:{getElementById:()=>null},AbortController,
    setTimeout,clearTimeout,fetch:async url=>{
      calls.push(url);
      const ally=url==='/api/rivals-stats?v=3';
      return {ok:ally||ok,json:async()=>ally?fixture:magnetic};
    }};
  vm.runInNewContext(code,context);
  const factory = context.window.createRivalsStats;
  const counter = element(), synergy = element();
  let enemy=[], ally=[], opened;
  const jump = link=>{opened=link};
  function render(){
    controller.render(synergy,ally,'synergy');
    controller.render(counter,enemy,'counter_tip');
  }
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  const official = ()=>[{a:'Spider-Man',b:'Namor',id:'one',beneficiary:'Namor'},
    {a:'Dracula',b:'Spider-Man',id:'two',beneficiary:'Dracula'}];
  const withPortraits=roster.map(h=>({...h,img:h.name+'.webp',
    role:['Namor','Spider-Man','The Punisher'].includes(h.name)?'Duelist':'Vanguard'}));
  let controller=factory(withPortraits,jump,String,official);
  render();
  assert.deepEqual(calls,[]);
  assert.match(synergy.innerHTML,/Select an ally/);
  ally=['Spider-Man'];
  render();
  assert.doesNotMatch(synergy.innerHTML,/rn-teamup-unrated|rn-teamup-jump/);
  await settle();
  assert.deepEqual(calls,['/api/rivals-stats?v=3']);
  assert.match(counter.innerHTML,/Select an enemy/);
  const allyList = synergy.innerHTML;
  enemy=['Magneto'];
  render();
  await settle();
  assert.equal(calls[1],'/api/counter-ratings?hero=magneto');
  assert.match(counter.innerHTML,/Could not refresh/);
  assert.doesNotMatch(counter.innerHTML,/pp\b|%|batru\.gg/);
  assert.match(synergy.innerHTML,/55.0%/);
  assert.match(synergy.innerHTML,/\+3.5 pp/);
  assert.match(synergy.innerHTML,/batru\.gg/);
  assert.doesNotMatch(synergy.innerHTML,/counterwatch\.gg|weighted matches/);
  assert.equal(synergy.innerHTML,allyList);
  assert.doesNotMatch(synergy.innerHTML+counter.innerHTML,/<select|data-stat-filter/);
  ok=true;
  counter.click({statAction:'retry'});
  await settle();
  assert.match(counter.innerHTML,/data-stat-hero="Captain America"/);
  assert.match(counter.innerHTML,/data-stat-hero="The Punisher"/);
  assert.doesNotMatch(counter.innerHTML+synergy.innerHTML,/<details|<summary|rn-stat-breakdown|rn-pair-line/);
  assert.doesNotMatch(counter.innerHTML,/favorable|>Even<|>Pairs</i);
  assert.match(counter.innerHTML,/counterwatch\.gg\/stats\/marvel-rivals\/counters\/magneto/);
  assert.doesNotMatch(counter.innerHTML,/players|player count|1,256/i);
  assert.match(counter.innerHTML,/\+1\.9/);
  assert.match(counter.innerHTML,/−2\.0/);
  assert.doesNotMatch(counter.innerHTML,/Win rate|%|batru\.gg/);
  assert.equal(synergy.innerHTML,allyList);
  const counterList = counter.innerHTML;
  ally=[];
  render();
  assert.equal(counter.innerHTML,counterList);
  assert.match(synergy.innerHTML,/Select an ally/);
  ally=['Spider-Man'];
  controller=factory(withPortraits,jump,String,official);
  render();
  assert.match(counter.innerHTML,/data-stat-hero="The Punisher"/);
  assert.match(synergy.innerHTML,/55.0%/);
  assert.equal(calls.length,3);
  assert.match(synergy.innerHTML,/Open Spider-Man \+ Namor Team-Up in Notebook/);
  assert.doesNotMatch(synergy.innerHTML,/Dracula|rn-teamup-unrated|without stats/);
  const buttons = [...synergy.innerHTML.matchAll(/<button [^>]*data-stat-action="teamup"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.equal(buttons.length,1);
  const body = buttons[0][1];
  assert.match(body,/rn-teamup-label">\s*<svg[^>]*>[\s\S]*?<\/svg>OFFICIAL TEAMUP\s*<\/span>\s*<span class="rn-teamup-ability"/);
  assert.deepEqual([...body.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),['Spider-Man.webp','Namor.webp']);
  assert.doesNotMatch(body,/rn-teamup-skill|rn-teamup-recipient|Spider-Man<|\(Namor\)/);
  assert.match(body,/data-benefit="right"/);
  assert.match(synergy.innerHTML,/Open Spider-Man \+ Namor Team-Up in Notebook\. Benefits Namor/);
  assert.doesNotMatch(counter.innerHTML,/rn-teamup-jump/);
  synergy.click({statAction:'teamup',pair:'0'});
  assert.equal(opened.id,'one');
  assert.equal(opened.hero,'Namor');
  assert.equal(counter.innerHTML,counterList);
  ally=['Namor'];
  render();
  const reverse=synergy.innerHTML.match(/<button [^>]*data-stat-action="teamup"[^>]*>([\s\S]*?)<\/button>/)[1];
  assert.deepEqual([...reverse.matchAll(/<img src="([^"]+)"/g)].map(m=>m[1]),['Namor.webp','Spider-Man.webp']);
  assert.match(reverse,/data-benefit="left"/);
  assert.match(synergy.innerHTML,/Namor ← Spider-Man/);
  ally=['Spider-Man','Namor'];
  render();
  assert.doesNotMatch(synergy.innerHTML+counter.innerHTML,/Selected duos?|How to read|rn-stat-info|rn-active-duos/i);
  assert.doesNotMatch(synergy.innerHTML,/data-stat-hero="(?:Spider-Man|Namor)"|rn-teamup-jump/);
  assert.match(synergy.innerHTML,/data-stat-hero="Hulk"/);
  assert.equal(counter.innerHTML,counterList);
});
