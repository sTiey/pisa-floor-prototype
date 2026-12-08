import * as THREE from 'three';

/*
 * What a glossy floor mirrors: the room drawn once more from below the floor (a camera mirrored in
 * the plane of the tile tops) into a half-size picture, which the tile material reads in place of
 * the room-light reflection (IBL). three's own BRDF still weighs it, so it is faint looking straight
 * down and strong at a low angle, as on a real polished tile; it blurs with the tile's roughness
 * (mipmaps) and ripples with its relief (normal map). Only polished and gloss floors use it, and it
 * is drawn only when the view is drawn.
 */

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class FloorReflection {
  readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
  });
  private camera = new THREE.PerspectiveCamera();
  private matrix = new THREE.Matrix4();
  readonly uniforms = { reflMap: { value: this.target.texture }, reflMatrix: { value: this.matrix }, reflGain: { value: 1 } };

  setSize(w: number, h: number) {
    this.target.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  }

  /** Draws the mirrored room for a floor whose top is at height y (m), with `hidden` left out. */
  update(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, y: number, hidden: THREE.Object3D[]) {
    const cam = this.camera;
    // mirror the eye and where it looks in the plane y
    const eye = camera.getWorldPosition(new THREE.Vector3());
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).add(eye);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()));
    cam.position.set(eye.x, 2 * y - eye.y, eye.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(look.x, 2 * y - look.y, look.z);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    // a mirror turns left and right round: a view offset sideways turns round with it (as three's Reflector)
    cam.projectionMatrix.elements[8] *= -1;
    cam.projectionMatrix.elements[12] *= -1;
    cam.far = camera.far;

    this.matrix.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // oblique near plane: nothing below the floor gets into the picture
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y).applyMatrix4(cam.matrixWorldInverse);
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = cam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const was = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(before);
    hidden.forEach((o, i) => (o.visible = was[i]));
  }

  /** Makes a tile material read the reflection (call before its first use). */
  apply(mat: THREE.MeshStandardMaterial) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 reflMatrix;\nvarying vec4 vReflCoord;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvReflCoord = reflMatrix * modelMatrix * vec4( transformed, 1.0 );');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D reflMap;\nuniform float reflGain;\nvarying vec4 vReflCoord;')
        .replace(
          '#include <lights_fragment_maps>',
          /* glsl */ `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
{
  // the tile's relief bends what it mirrors a little, as on a real glazed face
  vec2 ruv = vReflCoord.xy / vReflCoord.w + ( normal - nonPerturbedNormal ).xy * 0.012;
  // blurred with roughness: a polished face mirrors sharp, a gloss one soft
  float lod = clamp( material.roughness * 14.0, 0.0, 7.0 );
  radiance = textureLod( reflMap, ruv, lod ).rgb * reflGain;
}
#endif`,
        );
    };
    mat.customProgramCacheKey = () => 'floor-reflection';
    mat.needsUpdate = true;
  }

  dispose() {
    this.target.dispose();
  }
}
