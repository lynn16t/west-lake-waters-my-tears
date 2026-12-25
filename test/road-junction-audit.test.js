import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Group } from 'three';
import { getMapRoadNetwork } from '../src/game-map.js';
import { gushanGradingPads } from '../src/gushan-pads.js';
import { modernSites } from '../src/modern-sites.js';
import { blendProfile } from '../src/road-junctions.js';
import { causewayRoutes, projectRoadNetwork, stairLine, surveyRoads, surveyedTrails } from '../src/road-network.js';
import { buildRoads, prepareRoadRoutes } from '../src/roads.js';
import { gushanInnerPaths, gushanNorthWalk, gushanSouthWalk, modernWaterWalks } from '../src/modern-plans.js';
import { modernParkSurfaces, modernPaths, modernRoads } from '../src/modern-survey.js';
import { terrainSurface } from '../src/terrain.js';
import { lineDistance, meters, metersPerUnit } from '../src/world.js';
import { westlakeTrails } from '../src/westlake-trails.js';

const terrainBytes = await readFile(new URL('../public/assets/west-lake-glo30.bin', import.meta.url));
const terrainBuffer = terrainBytes.buffer.slice(terrainBytes.byteOffset, terrainBytes.byteOffset + terrainBytes.byteLength);

test('西湖天下景亭入口坡面与石阶冠部高程相接', () => {
  const pad = gushanGradingPads.find(({ id }) => id === 'tianxiajing-pad');
  const site = modernSites.find(({ id }) => id === 'tianxiajing');
  assert.ok(pad, '天下景亭台基应存在');
  assert.ok(site, '天下景亭应在地图景点列表中');
  assert.deepEqual(site.position, [-11.02, -21.75]);
  assert.equal(pad.height, 5.4);

  const surface = terrainSurface(new Group(), terrainBuffer, true);
  const x = -11.02;
  const zStart = -18.58;
  const zEnd = -21.68;
  const start = surface.heightAt(x, zStart);
  const stairStart = surface.heightAt(x, -19.44);
  const crest = surface.heightAt(x, -21.48);
  const end = surface.heightAt(x, zEnd);
  const stairRise = crest - stairStart;
  let maximumGrade = 0;
  const sampleStep = 0.02;
  let previous = start;
  for (let z = zStart - sampleStep; z >= zEnd - 1e-9; z -= sampleStep) {
    const current = surface.heightAt(x, z);
    maximumGrade = Math.max(maximumGrade, Math.abs(current - previous) / (sampleStep * metersPerUnit));
    previous = current;
  }

  assert.ok(Math.abs(crest - meters(pad.height)) < meters(0.03), '石阶冠部应贴合台基，实际 ' + (crest * metersPerUnit).toFixed(3) + ' m');
  assert.ok(stairRise * metersPerUnit >= 3.1 && stairRise * metersPerUnit <= 3.5, '石阶总升高应与固定踏步模型相配，实际 ' + (stairRise * metersPerUnit).toFixed(3) + ' m');
  assert.ok(maximumGrade < 0.07, '入口铺装坡度应低于 7%，实际 ' + (maximumGrade * 100).toFixed(2) + '%');
  assert.ok(Math.abs(end - crest) < meters(0.03), '亭台前平台应与石阶冠部齐平');
  console.log(JSON.stringify({ entryMeters: start * metersPerUnit, stairStartMeters: stairStart * metersPerUnit, crestMeters: crest * metersPerUnit, endMeters: end * metersPerUnit, stairRiseMeters: stairRise * metersPerUnit, maximumGrade }));
});

test('路口高度缝隙在 30 厘米内吸附到相交道路面', () => {
  const triangle = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
  ];
  const withinTolerance = [0.25, meters(0.24), 0.25, 0, 0, 0, 0, 0, 0, 0];
  const outsideTolerance = [0.25, meters(0.31), 0.25, 0, 0, 0, 0, 0, 0, 0];
  assert.equal(blendProfile(withinTolerance, triangle, false, true)[1], 0);
  assert.equal(blendProfile(outsideTolerance, triangle, false, true)[1], meters(0.31));
});

test('核对 2D 与 3D 道路折线来源及孤山补充支线', () => {
  assert.ok(modernWaterWalks.some(({ points }) => points === gushanSouthWalk));
  assert.ok(modernWaterWalks.some(({ points }) => points === gushanNorthWalk));
  assert.ok(modernRoads.beishan.length > 0 && modernRoads.nanshan.length > 0 && modernRoads.parks.length > 0);
  assert.ok(modernPaths.bai.length > 2 && modernPaths.su.length > 2);
  assert.equal(gushanInnerPaths.length,4);
  for (const path of gushanInnerPaths) {
    assert.ok(lineDistance(-6.05,-20.68,path)>meters(12),'孤山支路应避开漆器馆');
  }
  assert.ok(westlakeTrails.length >= 500);

  for (const points of [...modernRoads.beishan, ...modernRoads.nanshan]) {
    assert.ok(surveyRoads.some(road => road.layer === 'arterials' && road.points === points));
  }
  for (const [i, points] of modernRoads.parks.entries()) {
    // 长桥公园接岸处调整了起点，以原园路末端和材质核对。
    assert.ok(surveyRoads.some(road => road.points.at(-1) === points.at(-1) && road.kind === modernParkSurfaces[i]));
  }
  assert.ok(surveyRoads.every(road => road.layer !== 'trails'));
  for (const id of ['bai', 'su', 'yang']) {
    assert.equal(causewayRoutes.find(route => route.id === id)?.points, modernPaths[id]);
  }
  assert.equal(surveyedTrails.length, westlakeTrails.length);
  for (const [i, trail] of surveyedTrails.entries()) assert.equal(trail.points, westlakeTrails[i]);

  // 用孤山片区实际铺路，核对场景投影和场景加载前的地图路网。
  const shore = [gushanSouthWalk, gushanNorthWalk];
  const roads = surveyRoads.filter(({ points }) => shore.includes(points) || gushanInnerPaths.includes(points));
  const root = new Group();
  const network = projectRoadNetwork(buildRoads(root, roads, () => 0, () => 1), root);
  const active = getMapRoadNetwork({ network });
  assert.equal(active, network, '地图应直接使用当前场景的路网');
  for (const map of [active, getMapRoadNetwork()]) {
    assert.equal(map.trails, westlakeTrails, '保留完整实测参考线，独立于铺装路网');
    assert.ok(map.parks.includes(stairLine));
    // 路口会吸附，弯道会倒圆。用各段中点辨认整条折线，南北环岛路的端点相同。
    for (const path of [...shore, ...gushanInnerPaths]) {
      const lines = shore.includes(path) ? map.waterWalks.map(walk => walk.points) : map.parks;
      const matches = lines.some(line => path.slice(1).every(([x, z], i) =>
        lineDistance((path[i][0] + x) / 2, (path[i][1] + z) / 2, line) < meters(.1)));
      assert.ok(matches, '缺少孤山路段 ' + JSON.stringify(path[0]));
    }
  }
});

test('北山街末段合并后逐渐收窄至东岸青石步道宽度',()=>{
  const walk=modernWaterWalks.find(w=>w.shoreShelf);
  const [x,z]=walk.points.at(-1);
  const street=prepareRoadRoutes(surveyRoads).find(r=>r.layer==='arterials' && lineDistance(x,z,r.points)<meters(1));
  assert.ok(street);
  assert.ok(Math.abs(street.rows.at(-1).halfWidth*2-walk.width)<meters(.01));
  assert.ok(street.rows.at(-4).halfWidth>street.rows.at(-1).halfWidth);
});
