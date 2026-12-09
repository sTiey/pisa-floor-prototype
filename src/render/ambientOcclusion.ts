import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/*
 * Ambient occlusion for the picture at rest: the soft dark where a cabinet meets the wall, at the
 * foot of a column, along the corners of the room. Without it the cabinet melted into the wall
 * behind it. It is worked out (GTAO, full size, denoised) only once the view has held still, and
 * faded in over a few frames: it costs many times a plain frame, too much while a finger turns the view.
 * (At half size or with 8 samples the corners came out speckled.)
 * Loaded on first use, so it adds nothing to the app's first download.
 */

/**
 * Lays the occlusion on the picture: multiplies it in, softened first by a small gaussian (5 x 5,
 * about 1.5 px): GTAO's own denoise left a fine grain round silhouettes, a cabinet's top edge on the wall.
 */
const blendMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: { tAO: { value: null }, texel: { value: new THREE.Vector2() }, amount: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tAO;
      uniform vec2 texel;
      uniform float amount;
      varying vec2 vUv;
      void main() {
        float ao = 0.0, sum = 0.0;
        for (int x = -2; x <= 2; x++)
          for (int y = -2; y <= 2; y++) {
            float w = exp(-float(x * x + y * y) / 4.5);
            ao += texture2D(tAO, vUv + vec2(float(x), float(y)) * texel).r * w;
            sum += w;
          }
        gl_FragColor = vec4(vec3(mix(1.0, ao / sum, amount)), 1.0);
      }`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendEquation: THREE.AddEquation,
  });

export class RestingAO {
  private pass: GTAOPass;
  private quad: FullScreenQuad;
  private blend = blendMaterial();

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number) {
    this.pass = new GTAOPass(scene, camera, Math.max(1, w), Math.max(1, h));
    this.pass.output = GTAOPass.OUTPUT.Off;
    // a corner darkest on its line and fading out slowly until it is hardly there (Tai 2026-12-09: the
    // corners at rest were too dark, a band with an edge): a reach of 1 m, more samples close in
    // (distanceExponent 2), and lighter (scale = power 0.5). Measured across a room's corner: 0.66 at the
    // line, gone at 40-80 px (0.3 m reach, full strength) -> 0.81, 0.97 at 80 px, 0.99 at 160 px.
    // A thin thickness and a wide denoise, or a cabinet in front of a wall left a speckled halo on the wall.
    this.pass.updateGtaoMaterial({ radius: 1, distanceExponent: 2, thickness: 0.5, distanceFallOff: 1, scale: 0.5, samples: 16 });
    this.pass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 12, rings: 4, samples: 32 });
    this.quad = new FullScreenQuad(this.blend);
  }

  /** Drawing-buffer size of the view. */
  setSize(w: number, h: number) {
    this.pass.setSize(Math.max(1, w), Math.max(1, h));
  }

  /** Works out the occlusion of the view as it stands, with `hidden` (labels, arrows) left out. */
  compute(renderer: THREE.WebGLRenderer, hidden: THREE.Object3D[]) {
    const was = hidden.map((o) => o.visible);
    for (const o of hidden) o.visible = false;
    const before = renderer.getRenderTarget();
    this.pass.render(renderer, null as unknown as THREE.WebGLRenderTarget, null as unknown as THREE.WebGLRenderTarget, 0, false);
    // the pass leaves its own target bound: the next picture would be drawn into the occlusion
    renderer.setRenderTarget(before);
    hidden.forEach((o, i) => (o.visible = was[i]));
  }

  /** Darkens what is on the screen by the occlusion, `amount` 0..1. */
  apply(renderer: THREE.WebGLRenderer, amount: number) {
    const t = this.pass.pdRenderTarget;
    this.blend.uniforms.tAO.value = t.texture;
    this.blend.uniforms.texel.value.set(1 / t.width, 1 / t.height);
    this.blend.uniforms.amount.value = amount;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    this.quad.render(renderer);
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.pass.dispose();
    this.quad.dispose();
    this.blend.dispose();
  }
}
