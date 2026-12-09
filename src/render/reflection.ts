import * as THREE from 'three';
import { lightIndoors, UNSEEN } from './interiorLight';

/*
 * What a glossy floor mirrors: the room drawn once more from below the floor (a camera mirrored in
 * the plane of the tile tops) into a half-size picture, which the tile material reads in place of
 * the room-light reflection (IBL). three's own BRDF still weighs it, so it is faint looking straight
 * down and strong at a low angle, as on a real polished tile; it blurs as the tile's roughness and the
 * mirrored thing's height off the floor make it (see apply) and ripples with its relief (normal map). Every floor uses it (Tai 2026-12-09: a matte
 * floor mirrors too, only blurred), and it mirrors the room as it really stands (full walls, the
 * ceiling and its downlights), whatever the view cuts away. Drawn only when the view is drawn.
 */

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class FloorReflection {
  readonly target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    // how far off the floor each mirrored thing stands: the blur grows with it (see apply)
    depthTexture: new THREE.DepthTexture(1, 1),
  });
  /** Sees the room as it really stands too (UNSEEN: full walls, ceiling, the downlights' faces). */
  private camera = (() => {
    const c = new THREE.PerspectiveCamera();
    c.layers.enable(UNSEEN);
    return c;
  })();
  private matrix = new THREE.Matrix4();
  readonly uniforms = {
    reflMap: { value: this.target.texture },
    reflDepth: { value: this.target.depthTexture },
    reflMatrix: { value: this.matrix },
    /** The mirror camera's inverse projection: a mirrored point's place from the depth picture. */
    reflProjInv: { value: new THREE.Matrix4() },
    /** tan of half the view's height angle: a length at a distance as part of the picture's height. */
    reflTanHalf: { value: 0.36 },
    reflGain: { value: 1 },
    reflTexel: { value: new THREE.Vector2(1, 1) },
  };

  constructor() {
    // the streaks a rough floor draws out (see apply) are the GPU's anisotropic filtering
    this.target.texture.anisotropy = 16;
  }

  setSize(w: number, h: number) {
    const tw = Math.max(1, Math.round(w / 2)), th = Math.max(1, Math.round(h / 2));
    this.target.setSize(tw, th);
    this.uniforms.reflTexel.value.set(1 / tw, 1 / th);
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
    this.uniforms.reflProjInv.value.copy(cam.projectionMatrixInverse);
    this.uniforms.reflTanHalf.value = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;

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
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D reflMap;\nuniform sampler2D reflDepth;\nuniform mat4 reflProjInv;\nuniform float reflTanHalf;\nuniform float reflGain;\nuniform vec2 reflTexel;\nvarying vec4 vReflCoord;',
        )
        .replace(
          '#include <lights_fragment_maps>',
          /* glsl */ `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
{
  vec2 ruv = vReflCoord.xy / vReflCoord.w;
  // One physics for every floor, its roughness the only difference (Tai 2026-12-09: "every material meets
  // the same thing: physics"). The rays a face sends back fan out in a cone as wide as its roughness
  // squared (GGX alpha), so what it mirrors blurs by (how far that thing stands off the floor along the
  // ray) x alpha: sharp where a wall meets the floor, softer up the wall, a downlight's face only a soft
  // glow on a matte floor and a sharp point on a polished one. Seen at a slant the floor draws that blur
  // out along the line of sight by 1 / cos(view angle): the long streaks of walls, door frames and chair
  // legs in a photograph of a real floor. How much it mirrors at all stays three's BRDF (roughness, angle).
  float pisaR = material.roughness;
  float pisaA = pisaR * pisaR;
  float pisaD = texture2D( reflDepth, ruv ).r;
  vec4 pisaP = reflProjInv * vec4( ruv * 2.0 - 1.0, pisaD * 2.0 - 1.0, 1.0 );
  pisaP.xyz /= pisaP.w;
  float pisaFar = pisaD >= 1.0 ? 1e4 : length( pisaP.xyz );
  float pisaGap = clamp( pisaFar - length( vViewPosition ), 0.0, 20.0 );
  float pisaZ = max( pisaD >= 1.0 ? length( vViewPosition ) + 20.0 : - pisaP.z, 0.05 );
  // The face's relief (normal map) tilts each bit of it, and what a tilted bit mirrors moves by twice the
  // tilt times how far that thing stands off the floor (as part of the picture): grain and relief catch
  // the bright and the dark of the room, glinting and darkening, on every material (Tai 2026-12-09: "dark
  // and bright in it, every material"). It was a fixed 0.012 shift: the relief hardly showed in the mirror.
  ruv += clamp( ( normal - nonPerturbedNormal ).xy * pisaGap / ( pisaZ * reflTanHalf ), - 0.15, 0.15 );
  // The cone's width: GGX's reflected lobe falls to half its peak 2 atan(0.64 alpha) off the mirror
  // direction (with alpha alone the cone was too narrow: a downlight's face kept its light in too small a
  // patch and a rough wood floor showed it as a bright white blot). Its radius at the mirrored thing, as
  // part of the picture's height and width, drawn out along the line of sight.
  float pisaSpread = tan( min( 2.0 * atan( 0.64 * pisaA ), 1.3 ) );
  float pisaUv = pisaGap * pisaSpread / ( 2.0 * pisaZ * reflTanHalf );
  float pisaNV = max( dot( nonPerturbedNormal, geometryViewDir ), 0.15 );
  float pisaAspect = reflTexel.y / reflTexel.x;
  vec2 pisaRad = vec2( pisaUv / pisaAspect, pisaUv / pisaNV );
  // Twelve looks spread over that (a sunflower disc, the same at every pixel: turned per pixel it came out
  // speckled and crawled as the view moved), heavier near the middle as the lobe is; each look blurred just
  // enough to fill between them (textureGrad, drawn out along the line of sight like the disc). Blurring by
  // a coarse mip level alone made squares.
  const float pisaPhi = 0.0;
  vec2 pisaFoot = max( pisaRad * 0.6, reflTexel );
  vec3 pisaSum = vec3( 0.0 );
  float pisaW = 0.0;
  for ( int i = 0; i < 12; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 12.0 );
    float a = float( i ) * 2.3999632 + pisaPhi;
    float w = exp( - 2.0 * r * r );
    pisaSum += textureGrad( reflMap, ruv + vec2( cos( a ), sin( a ) ) * r * pisaRad, vec2( pisaFoot.x, 0.0 ), vec2( 0.0, pisaFoot.y ) ).rgb * w;
    pisaW += w;
  }
  radiance = pisaSum / pisaW * reflGain;
}
#endif`,
        );
      // its own onBeforeCompile stands in for the one every standard material has: keep inside light inside
      lightIndoors(shader);
    };
    mat.customProgramCacheKey = () => 'floor-reflection';
    mat.needsUpdate = true;
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }
}
