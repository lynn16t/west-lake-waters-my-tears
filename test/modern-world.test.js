import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { modernBankDistance } from '../src/lake-layout.js';
import { lakePavilion, northPeak, poolTowers, southPeak, tenScenes, towerSite, visibleSitesAt } from '../src/modern-sites.js';
import { bridgeCenters, modernRoads, modernWater } from '../src/modern-survey.js';
import { scenicGuests, scenicGuestsBySite, scenicStories } from '../src/scenic-stories.js';
import { chapters } from '../src/history.js';
import { metersPerUnit } from '../src/world.js';

test('现状水线保留岛内水面，三座石塔在岛南水面',()=>{
  assert.ok(modernWater.every(polygon=>polygon.every(ring=>ring.length>=3)));
  assert.ok(modernWater[0].length>1);
  assert.ok(modernBankDistance(0,0)<0);
  assert.ok(modernBankDistance(...towerSite)>0);
  assert.ok(modernBankDistance(...lakePavilion)>0);
  for (const [index,point] of poolTowers.entries()) {
    assert.ok(modernBankDistance(...point)<0);
    const next=poolTowers[(index+1)%poolTowers.length];
    const span=Math.hypot(point[0]-next[0],point[1]-next[1])*metersPerUnit;
    assert.ok(span>59&&span<64);
  }
  assert.equal(bridgeCenters.length,7);
  for (const name of ['beishan','nanshan','parks']) assert.ok(modernRoads[name].length>1);
});

test('十景均有出处，人物动画与故事站点对应',()=>{
  assert.equal(tenScenes.length,10);
  assert.equal(new Set(tenScenes.map(site=>site.id)).size,10);
  assert.ok(tenScenes.every(site=>site.url.startsWith('https:')&&scenicStories[site.id]?.url.startsWith('https:')));
  assert.ok(visibleSitesAt('today').length>=10);
  assert.equal(visibleSitesAt('causeway').length,0);
  assert.deepEqual([...scenicGuestsBySite.keys()],tenScenes.map(site=>site.id));
  assert.equal(new Set(scenicGuests.map(guest=>guest.id)).size,scenicGuests.length);
  for (const guest of scenicGuests) {
    const source=scenicStories[guest.site];
    assert.ok(guest.title);
    if (guest.historicalChapter) {
      const chapter=chapters.find(chapter=>chapter.id===guest.historicalChapter);
      assert.equal(chapter.person,guest.person);
      assert.ok(guest.source?.url || source.chapter===guest.historicalChapter);
      continue;
    }
    assert.equal(guest.beats[0][0],0);
    assert.ok(guest.beats.every(([at],i)=>at<guest.duration&&(!i || at>guest.beats[i-1][0])));
    if (guest.staged) {
      assert.ok(guest.action);
      assert.ok(guest.beats[0][1].trim());
      assert.doesNotMatch(guest.beats[0][1],/^景观演绎/);
    } else if (guest.source) {
      assert.ok(guest.era && guest.source.url.startsWith('https:') && guest.source.note && guest.action);
    } else {
      assert.equal(source.guest,guest.id);
      assert.ok(guest.beats.some(([,line])=>line===source.quote));
    }
  }
});

test('同地人物保留各自的年代和出处，花港与孤山具有跨朝代展演',()=>{
  const named=site=>scenicGuestsBySite.get(site).filter(guest=>guest.era);
  assert.deepEqual(named('fish').map(guest=>guest.era),['清','南宋']);
  assert.deepEqual(named('moon').map(guest=>guest.person),['白居易','林逋','苏轼']);
  assert.deepEqual(named('leifeng-view').map(guest=>guest.era),['吴越','元']);
  assert.ok(named('moon').every(guest=>guest.source.url));
});

test('GLO-30 网格定位到两座高峰，湖面记录为同一水位',async()=>{
  const bytes=await readFile(new URL('../public/assets/west-lake-glo30.bin',import.meta.url));
  assert.equal(bytes.byteLength,533*453*2);
  const sample=(x,z)=>bytes.readInt16LE((Math.round((z+129)/.6)*533+Math.round((x+159)/.6))*2)/10;
  assert.ok(Math.abs(sample(...northPeak)-313)<7);
  assert.ok(Math.abs(sample(...southPeak)-257)<7);
  assert.equal(sample(0,0),sample(-9,-12));
});
