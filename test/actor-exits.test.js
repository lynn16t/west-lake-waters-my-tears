import test from 'node:test';
import assert from 'node:assert/strict';
import { Group, PerspectiveCamera, Vector3 } from 'three';
import { LakeScene } from '../src/scene.js';
import { chapters, supportStories } from '../src/history.js';
import { scenicGuests } from '../src/scenic-stories.js';

function residentScene(chapter) {
  const scene=Object.create(LakeScene.prototype);
  const stop=()=>assert.fail('人物互动不能重建世界、修改堤面或强制移动镜头');
  const root=new Group();
  const actor={root,mark:new Vector3(),duration:chapter.duration??8,update(){},setPropsVisible(){},
    support:supportStories[chapter.id] && {story:supportStories[chapter.id],hittable:()=>true}};
  const today=chapters.at(-1);
  Object.assign(scene,{
    chapter:today,present:today,modern:true,episode:today,world:{sites:new Map(),update:stop},
    residents:new Map([[chapter.id,actor]]),state:'ready',clock:12,construction:1,
    camera:new PerspectiveCamera(),lookMode:'mouse',velocity:new Vector3(),
    handlers:{controlsEnabled:()=>true,onMemory(){},onPerformance(){},onEpisode(){}},
    loadWorld:stop,enter:stop,frameSubject:stop,clearCameraPosition:stop,reportNavigation(){},
    applyLakeLight(){},createScenicEffects:()=>null,
  });
  return {scene,actor};
}

for(const chapter of [...chapters,...scenicGuests]) {
  for(const side of supportStories[chapter.id]?[false,true]:[false]) {
    test((side?supportStories[chapter.id].role:chapter.person)+' · '+chapter.id+' 原地结束、中止、重播',()=>{
      const {scene,actor}=residentScene(chapter);
      const subject=side?actor.support:actor;
      const {world,episode,camera}=scene;
      for(const finish of [false,true]){
        scene.route={chapter};
        scene.arrival={elapsed:0};
        scene.interact(false,{chapter,subject});
        assert.equal(scene.memory.resident,actor);
        assert.equal(scene.memory.side,side);
        scene.updateMemory(.4);
        camera.position.set(1,2,3);
        if(finish) scene.updateMemory(scene.memory.duration);
        else scene.clearMemory();
        assert.equal(scene.world,world);
        assert.equal(scene.episode,episode);
        assert.equal(scene.chapter,scene.present);
        assert.equal(scene.heldSubject,subject);
        assert.equal(scene.construction,1);
        assert.deepEqual(camera.position.toArray(),[1,2,3]);
        assert.ok(!scene.memory && !scene.route && !scene.arrival && !scene.buildCamera && scene.canInteract());
      }
    });
  }
}

test('北宋主线舟工结束不改变施工阶段',()=>{
  const chapter=chapters.find(c=>c.id==='causeway');
  for (const stage of ['W1','W3']) {
    const {scene,actor}=residentScene(chapter);
    Object.assign(scene,{modern:false,actor,episode:chapter,chapter,campaignStage:stage,construction:stage==='W1'?0:1});
    scene.playSupport();
    assert.ok(scene.memory.side);
    scene.updateMemory(10);
    assert.equal(scene.campaignStage,stage);
    assert.equal(scene.construction,stage==='W1'?0:1);
    assert.equal(scene.memory,null);
  }
});
