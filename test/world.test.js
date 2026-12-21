import assert from 'node:assert/strict';
import test from 'node:test';
import { chapters, geography, landmarksAt } from '../src/history.js';
import { approachPosition, arrivalRadius, canMoveTo, clampFlight, compassName, distanceTo, flightBounds, flightCeiling, flightClearance, gazeScore, headingTo, inspectionPoint, lakeAreaKm2, meters, metersPerUnit, nearbyStory, structureMeters, suConstruction, suDeckHeight, surfaceHeight, widths } from '../src/world.js';
import { triangleHeight } from '../src/terrain.js';
import { modernPaths } from '../src/modern-survey.js';
import { towerSite } from '../src/modern-sites.js';

test('准星容许躯干内的误差，保持当前目标，排除旁侧人物', () => {
  const head = {y:.16}, feet = {y:-.16};
  assert.ok(Number.isFinite(gazeScore({x:.024,y:.038},head,feet,1.7,9)));
  assert.equal(gazeScore({x:.058,y:0},head,feet,1.7,9),Infinity);
  assert.ok(Number.isFinite(gazeScore({x:.058,y:0},head,feet,1.7,9,true)));
  assert.equal(gazeScore({x:.18,y:0},head,feet,1.7,9,true),Infinity);
});

test('游览者只有实际到达故事范围内才遇见所选人物', () => {
  const su = chapters.find(chapter => chapter.id === 'causeway');
  assert.equal(nearbyStory(su.view[0], su.view[2]), null);
  const [x, z] = approachPosition(su);
  assert.ok(distanceTo(x, z, su) < arrivalRadius);
  assert.equal(nearbyStory(x, z), su);
  assert.equal(nearbyStory(x, z, new Set([su.id])), null);
});

test('选择目的地后，经过另一处故事也不会提前打开年代', () => {
  const su = chapters.find(chapter => chapter.id === 'causeway');
  const snow = chapters.find(chapter => chapter.id === 'snow');
  const [x, z] = approachPosition(su);
  assert.equal(nearbyStory(x, z, new Set(), snow), null);
  assert.equal(nearbyStory(...approachPosition(snow), new Set(), snow), snow);
});

test('水面可泛舟，地标按期影响岸面和通行', () => {
  const ancient = landmarksAt('spring');
  const modern = landmarksAt('today');
  assert.equal(surfaceHeight(0, 0, modern), 0);
  assert.equal(surfaceHeight(-18.7, 5.3, ancient), 0);
  assert.equal(surfaceHeight(...modernPaths.su[6],modern),suDeckHeight);
  assert.ok(canMoveTo(...geography.leifeng, ancient));
  assert.ok(!canMoveTo(...towerSite,modern));
  assert.ok(!canMoveTo(44,0,modern));
});

test('苏堤展演从无堤开始，土堤先于最后一批桥孔完工', () => {
  const state = landmarksAt('causeway');
  assert.deepEqual(suConstruction(0),{earth:0,bridges:0});
  assert.equal(surfaceHeight(...geography.su[6],state,0),0);
  const midway = suConstruction(12);
  assert.ok(midway.earth > midway.bridges && midway.bridges > 0);
  assert.equal(suConstruction(18).earth,1);
  assert.ok(suConstruction(18).bridges < 1);
  assert.deepEqual(suConstruction(22),{earth:1,bridges:1});
  assert.equal(surfaceHeight(...geography.su[6],state,1),suDeckHeight);
  assert.equal(widths.su*metersPerUnit*2,35);
  assert.equal(structureMeters.suBridges.length,6);
  const length = geography.su.slice(1).reduce((sum,[x,z],i)=>sum+Math.hypot(x-geography.su[i][0],z-geography.su[i][1]),0);
  assert.ok(Math.abs(length*metersPerUnit-2797) < 14);
});

test('人物、导航距离和水域面积使用同一世界米制', () => {
  const snow = chapters.find(chapter => chapter.id === 'snow');
  assert.equal(lakeAreaKm2, 6.38);
  assert.ok(metersPerUnit > 39 && metersPerUnit < 41);
  assert.ok(Math.abs(distanceTo(...approachPosition(snow), snow) * metersPerUnit - 8.1) < .0001);
  assert.equal(meters(500) * metersPerUnit, 500);
});

test('指北和指东与地图的坐标方向一致', () => {
  assert.equal(compassName(headingTo(0,0,0,-5)), '北');
  assert.equal(compassName(headingTo(0,0,5,0)), '东');
  assert.equal(compassName(headingTo(0,0,-5,0)), '西');
});

test('飞行可越过沿岸高程，同时遵守实景网格及高度边界', () => {
  const height = (x,z) => x === flightBounds.east && z === flightBounds.north ? meters(73) : 0;
  assert.deepEqual(clampFlight(99, -2, -99, height), [flightBounds.east, meters(73) + flightClearance, flightBounds.north]);
  assert.equal(clampFlight(0, meters(120), 0, height)[1], meters(120));
  assert.equal(clampFlight(0, meters(1000), 0, height)[1], flightCeiling);
  assert.equal(triangleHeight(.25,.25,0,4,4,0), 2);
  assert.equal(triangleHeight(.75,.75,0,4,4,0), 2);
  assert.equal(triangleHeight(.5,.5,0,4,4,0), 4);
});

test('人物取景会抬高视点，再避开仍遮挡视线的方向', () => {
  const chapter = chapters.find(entry => entry.id === 'relic');
  const aim = { x: chapter.position[0], y: meters(2.4), z: chapter.position[2] };
  const floor = () => meters(3);
  const allow = ([x,y]) => x > aim.x && y >= meters(8);
  const shot = inspectionPoint(chapter, aim, floor, allow);
  assert.ok(allow(shot));
  assert.ok(Math.hypot(shot[0] - aim.x, shot[2] - aim.z) < arrivalRadius);
});
