import assert from 'node:assert/strict';
import test from 'node:test';
import { chapters, geography, landmarksAt, shoreLandmarksAt, supportStories } from '../src/history.js';

test('清代亭榭和现代复建建筑依时间轴分期出现', () => {
  for (const chapter of chapters.slice(0,7)) assert.equal(shoreLandmarksAt(chapter.id).length,0);
  assert.deepEqual(shoreLandmarksAt('rubble').map(site=>site.id),['moon','broken','su-stele']);
  assert.deepEqual(shoreLandmarksAt('today').map(site=>site.id),['moon','broken','su-stele','jixian','xiying']);
});

test('苏堤从元祐工程出现，唐代只呈现有诗作依据的白沙堤', () => {
  assert.equal(landmarksAt('wells').bai, null);
  assert.equal(landmarksAt('spring').bai, 'sand');
  for (const chapter of chapters.slice(0, 4)) assert.equal(landmarksAt(chapter.id).su, null);
  assert.equal(landmarksAt('causeway').su, 'building');
  assert.equal(landmarksAt('today').su, 'complete');
  assert.equal(landmarksAt('spring').su, null);
});

test('雷峰塔区分初建、重修、残塔、倒塌与新塔', () => {
  assert.deepEqual(chapters.map(chapter => landmarksAt(chapter.id).leifeng),
    [null, null, 'early', 'early', 'early', 'song-rebuilt', 'brick-core', 'ruins', 'modern']);
});

test('明代湖心亭和小瀛洲早于阮公墩，现式亭与断桥使用近现代阶段', () => {
  assert.equal(landmarksAt('survey').center, null);
  assert.equal(landmarksAt('survey').xiaoying, false);
  assert.equal(landmarksAt('snow').center, 'ming');
  assert.equal(landmarksAt('snow').xiaoying, true);
  assert.equal(landmarksAt('snow').yuan, false);
  assert.equal(landmarksAt('snow').bai, 'sand');
  assert.equal(landmarksAt('rubble').center, 'decline');
  assert.equal(landmarksAt('rubble').yuan, true);
  assert.equal(landmarksAt('rubble').bai, 'modern-bridge');
  assert.equal(landmarksAt('today').center, 'restored');
});

test('旧杨堤、民国遗迹和现代杨公堤分开建模', () => {
  assert.equal(landmarksAt('causeway').yang, null);
  assert.equal(landmarksAt('survey').yang, 'building');
  assert.equal(landmarksAt('snow').yang, 'historic');
  assert.equal(landmarksAt('rubble').yang, 'trace');
  assert.equal(landmarksAt('today').yang, 'restored');
  assert.notDeepEqual(geography.yang, geography.yangModern);
});

test('每条支线归属一个历史章节，字幕有顺序与出处', () => {
  for (const [chapter,story] of Object.entries(supportStories)) {
    assert.ok(chapters.some(entry=>entry.id===chapter));
    assert.equal(story.beats[0][0],0);
    assert.ok(story.beats.every(([at],index)=>at<story.duration && (!index || at>story.beats[index-1][0])));
    assert.ok(story.sources.length);
  }
  assert.match(supportStories.snow.beats.at(-1)[1],/莫说相公痴/);
});
