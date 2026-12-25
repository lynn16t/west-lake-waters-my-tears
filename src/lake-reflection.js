import * as T from 'three';
import { meters } from './world.js';

const lakeNormal=new T.Vector3(0,1,0);

export function projectReflection(camera,mirror,projection) {
  camera.updateMatrixWorld();
  mirror.position.setFromMatrixPosition(camera.matrixWorld).reflect(lakeNormal);
  mirror.up.setFromMatrixColumn(camera.matrixWorld,1).reflect(lakeNormal);
  const target=camera.getWorldDirection(new T.Vector3()).reflect(lakeNormal).add(mirror.position);
  mirror.lookAt(target);
  mirror.near=camera.near;
  mirror.far=camera.far;
  mirror.updateMatrixWorld();
  mirror.projectionMatrix.copy(camera.projectionMatrix);
  const matrix=mirror.projectionMatrix.elements;
  matrix[0]/=1.06;
  matrix[5]/=1.06;
  matrix[8]*=-1;
  matrix[12]*=-1;
  const plane=new T.Plane(lakeNormal.clone(),0).applyMatrix4(mirror.matrixWorldInverse);
  const clip=new T.Vector4(...plane.normal,plane.constant);
  const corner=new T.Vector4((Math.sign(clip.x)+matrix[8])/matrix[0],(Math.sign(clip.y)+matrix[9])/matrix[5],-1,
    (1+matrix[10])/matrix[14]);
  const denominator=clip.dot(corner);
  if (denominator<1e-5) return false;
  clip.multiplyScalar(2/denominator);
  matrix[2]=clip.x;
  matrix[6]=clip.y;
  matrix[10]=clip.z+1;
  matrix[14]=clip.w;
  mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert();
  projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
  return true;
}

export function createLakeReflection(renderer) {
  const reflectionCamera=new T.PerspectiveCamera();
  const reflectionTarget=new T.WebGLRenderTarget(2,2,{
    type:renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    depthBuffer:true,stencilBuffer:false,
  });
  reflectionTarget.texture.name='湖面倒影';
  const skyPosition=new T.Vector3();
  const size=new T.Vector2(),position=new T.Vector3(),rotation=new T.Quaternion();
  let previousFrame=-Infinity,previousScene=null,previousSky=null,previousInk=-1;
  let scale=.5;
  return {
    reflectionCamera,reflectionTarget,
    adapt(interval) {
      if (interval>.019) scale=.30;
      else if (interval<.0168) scale=.5;
    },
    render({stage,camera,water,sky,lawn,inkWeight,world},timestamp) {
      const uniforms=water.uniforms;
      // At overview altitude the water shader has faded fully to its sky reflection.
      if (!water.mesh.visible || camera.position.y<=0 || camera.position.y>=meters(450)) {
        uniforms.reflectionReady.value=0;
        return;
      }
      renderer.getDrawingBufferSize(size);
      const width=Math.max(2,Math.round(size.x*scale)),height=Math.max(2,Math.round(size.y*scale));
      const changed=width!==reflectionTarget.width || height!==reflectionTarget.height ||
        previousScene!==world || previousSky!==stage.environment || Math.abs(previousInk-inkWeight)>.06 ||
        !uniforms.reflectionReady.value;
      const distance=position.distanceToSquared(camera.position);
      const angle=rotation.angleTo(camera.quaternion);
      // A translating camera needs a new image and matching projection every frame.
      if (!changed && distance<1e-14 && angle<1e-6 && timestamp-previousFrame<100) return;
      if (!projectReflection(camera,reflectionCamera,uniforms.reflectionProjection.value)) {
        uniforms.reflectionReady.value=0;
        return;
      }
      reflectionTarget.setSize(width,height);
      const previousTarget=renderer.getRenderTarget();
      const previousShadow=renderer.shadowMap.needsUpdate;
      const lawnVisible=lawn.mesh.visible;
      skyPosition.copy(sky.mesh.position);
      try {
        water.mesh.visible=lawn.mesh.visible=false;
        sky.mesh.position.copy(reflectionCamera.position);
        renderer.shadowMap.needsUpdate=false;
        renderer.setRenderTarget(reflectionTarget);
        if (!renderer.autoClear) renderer.clear();
        renderer.render(stage,reflectionCamera);
        uniforms.tReflection.value=reflectionTarget.texture;
        uniforms.reflectionReady.value=1;
        previousFrame=timestamp;
        previousScene=world;
        previousSky=stage.environment;
        previousInk=inkWeight;
        position.copy(camera.position);
        rotation.copy(camera.quaternion);
      } finally {
        renderer.setRenderTarget(previousTarget);
        renderer.shadowMap.needsUpdate=previousShadow;
        sky.mesh.position.copy(skyPosition);
        water.mesh.visible=true;
        lawn.mesh.visible=lawnVisible;
      }
    },
    dispose() { reflectionTarget.dispose(); },
  };
}
