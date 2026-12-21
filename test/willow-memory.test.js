import test from 'node:test';
import assert from 'node:assert/strict';
import { Group } from 'three';
import { meters } from '../src/world.js';
import { plantedSite, syncWillow } from '../src/willow-memory.js';
import {
  createInitialCampaignState, completeConstructionAndWillow, awakenToModern,
  suWillowPlantingSpots, serializeCampaignState, deserializeCampaignState,
} from '../src/su-campaign.js';

for (const site of suWillowPlantingSpots) {
  test(site.name+'植柳后直接返今，读档和古今回看保留同一处树根',()=>{
    let state={...createInitialCampaignState(),node:'M5',worldStage:'W3',constructionDone:true};
    const scene={
      world:{root:new Group()},campaignStage:'W3',modern:false,
      handlers:{willowSite:()=>plantedSite(state)},
      floor:()=>meters(scene.modern?1:.4),
    };
    const [x,z]=site.pos;
    syncWillow(scene);
    assert.equal(scene.world.root.children.length,0);
    state=completeConstructionAndWillow(state,{x:x+meters(1),z});
    const young=syncWillow(scene);
    assert.deepEqual([young.position.x,young.position.z],site.pos);
    assert.equal(syncWillow(scene),young);
    state=deserializeCampaignState(serializeCampaignState(awakenToModern(state)));
    assert.equal(state.craneReleased,false);
    assert.equal(state.worldStage,'W4');
    assert.equal(state.willowPlantingSpotId,site.id);
    scene.modern=true;
    scene.campaignStage=null;
    const mature=syncWillow(scene);
    assert.equal(mature.userData.plantKind,'ezShoreWillow');
    assert.ok(mature.scale.y>young.scale.y*5);
    assert.deepEqual([mature.position.x,mature.position.z],site.pos);
    assert.equal(scene.world.root.children.length,1);
    scene.modern=false;
    for (const stage of ['W1','W2','W3']) {
      scene.campaignStage=stage;
      syncWillow(scene);
      assert.equal(scene.world.root.children.length,stage==='W3'?1:0);
    }
    assert.deepEqual(scene.world.willow.position,young.position);
  });
}
