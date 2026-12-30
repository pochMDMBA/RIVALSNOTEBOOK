// node --test scripts/test-counter-ratings.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const handler = require('../api/counter-ratings.js');
const response = () => ({
  headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},
  json(body){this.body=body},end(){}
});
const row = (slug,rating,n) => '<a href="/stats/marvel-rivals/heroes/'+slug+'">'+
  '<span>19</span><span>'+slug+'</span><span>'+rating+'</span>'+
  '<span title="High confidence: '+n+' players contributed duel data for this rating.">High</span></a>';

test('allow only single, supported enemy slugs for public reads',async t=>{
  const res = response();
  t.mock.method(global,'fetch',()=>assert.fail('no requests expected'));
  await handler({method:'POST'},res);
  assert.equal(res.code,405);
  for (const query of [{},{hero:'../other'},{hero:['magneto']},{hero:'magneto',q:'extra'}]) {
    await handler({method:'GET',query},res);
    assert.equal(res.code,400);
  }
});
test('keep signs, zeros and player counts from the selected enemy ranking',async t=>{
  const filler = 'adam-warlock angela black-cat black-panther black-widow blade bruce-banner cloak-dagger cyclops daredevil deadpool-duelist deadpool-strategist deadpool-vanguard devil-dinosaur doctor-strange dracula elsa-bloodstone emma-frost gambit gorr-the-god-butcher groot hawkeye hela human-torch invisible-woman iron-fist iron-man jeff-the-land-shark jubilee loki luna-snow'
    .split(' ').map(name=>row(name,'+0.2','123')).join('');
  const html = '<p>Updated Dec 30, 2026.</p><script>'+row('the-punisher','+9.0',123)+'</script>'+
    row('captain-america','+1.9',770)+row('the-punisher','−2.0','1,256')+
    row('namor','0.0',88)+row('wolverine','56.2%',888)+row('magneto','+0.2',55)+filler;
  let upstream;
  t.mock.method(global,'fetch',async url=>{
    upstream=url;
    return {ok:true,text:async()=>html};
  });
  const res = response();
  await handler({method:'GET',query:{hero:'magneto'}},res);
  assert.equal(upstream,'https://www.counterwatch.gg/stats/marvel-rivals/counters/magneto');
  assert.equal(res.code,200);
  assert.match(res.headers['Cache-Control'],/s-maxage/);
  assert.equal(res.body.enemy,'magneto');
  assert.equal(res.body.updated,'Dec 30, 2026');
  assert.deepEqual(res.body.ratings.slice(0,3),[
    ['captain-america',1.9,770],['the-punisher',-2,1256],['namor',0,88]
  ]);
  assert.equal(res.body.ratings.length,34);
});
test('fail closed for incomplete pages and upstream errors',async t=>{
  t.mock.method(console,'warn',()=>{});
  let ok=true;
  t.mock.method(global,'fetch',async()=>({ok,status:503,text:async()=>row('magneto','+1.9',770)}));
  const res = response();
  for (ok of [true,false]) {
    await handler({method:'GET',query:{hero:'captain-america'}},res);
    assert.equal(res.code,503);
    assert.equal(res.headers['Cache-Control'],'no-store');
    assert.ok(!res.body.ratings);
  }
});
