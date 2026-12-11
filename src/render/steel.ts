import * as THREE from 'three';
import { lightIndoors } from './interiorLight';

/*
 * The rail's black steel (Tai 2026-12-11): ambientCG Metal046A, the set Tai picked in D:\Downloads\steel — a
 * dark peened metal, Metallic 1, its colour, roughness and normal images in public/textures/steel
 * (scripts/prepare-steel.py). Images, not grain worked out in the shader: the GPU evens them out with
 * distance (a shader-made grain broke into pixels, Tai 2026-12-11). Projected from three sides and blended
 * like Blender's BOX (a post shows no streaks), in the world's coordinates, so a rail stretched to its length
 * and the joint beside it share one surface (in each part's own, they read as two shades, "สีไม่สม่ำเสมอ").
 */

/** One image across this many metres. */
const TILE_M = 0.06; // Tai 2026-12-11 "ละเอียดกว่านี้" twice: 0.4, then 0.12, read coarse
/** The set's colour, times this: in a lit room its Metallic 1 read as grey galvanised steel; Tai wants black (2026-12-11 "ดำ"). */
const SHADE = 0.6; // the 60/40 mix is half as bright as Metal046A alone: 0.6 keeps the black Tai OKd (~0.032 linear)
/** How much of the room the steel mirrors inside (1 = the probe's light as it is). */
const ROOM_GAIN = 1;
/** The rim lights: their strength, and their highlight's roughness against the steel's own (smaller = a thinner line). */
const RIM = 30;
const RIM_SHARP = 0.3;
const mats = new Map<string, THREE.MeshPhysicalMaterial>();
/**
 * A coloured part (a sahara handrail, the rings on a picket): Pisa's colour as a metal, as Pisa's web values have
 * it, with the steel's surface on it (Tai 2026-12-11: the shiny gold read better than a satin coat, "แต่ไม่มี
 * texture"). Its colour, times this: Pisa's viewer shows it against a darker studio; in a lit room #FFE0B8 mirrored
 * the room as pale cream, not the sandy gold of Pisa's own pictures.
 */
const METAL_TONE = 0.55;
let images: Record<'steelColor' | 'steelRough' | 'steelNormal', { value: THREE.Texture }> | null = null;

/** The rail's own light, shared by the steel and Pisa's coloured parts (a sahara handrail, the rings on a picket). */
const railUniforms = {
  steelRoom: { value: ROOM_GAIN },
  steelRim: { value: RIM },
  steelRimSharp: { value: RIM_SHARP },
};

/**
 * The rail's light on a standard material's shader (after lightIndoors). Inside, the house's light keeps the sky
 * out of every reflection (interiorLight.ts): a metal would reflect only the downlights' small faces and read as
 * a black cut-out, so the room's own light, the probe, seen along the reflection stands in for the room around it
 * (a satin metal blurs it anyway), its brightness only: the walls' warmth on it turned the steel brown (the
 * animation's rule: steel stays neutral, R-B < 0.02). And the rim lights, the rail's own (Blender's light linking,
 * as the animation's CU_LINK_MetalOnly): three small lights a little behind the rail, moving with the view, so a
 * thin line of light runs along every bar and post whichever way it is looked at (Tai 2026-12-11).
 */
export function railLight(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, railUniforms);
  const swap = (from: string, to: string) => {
    if (!shader.fragmentShader.includes(from)) throw new Error(`railLight: ${from.slice(0, 40)}`);
    shader.fragmentShader = shader.fragmentShader.replace(from, to);
  };
  swap('#include <common>', '#include <common>\nuniform float steelRoom;\nuniform float steelRim;\nuniform float steelRimSharp;');
  swap(
    'irradiance += pisaIn * pisaLow * getLightProbeIrradiance( lightProbe, geometryNormal );',
    'irradiance += pisaIn * pisaLow * vec3( dot( getLightProbeIrradiance( lightProbe, geometryNormal ), vec3( 0.2126, 0.7152, 0.0722 ) ) );',
  );
  swap(
    'radiance += ( 1.0 - pisaIn ) * iblRadiance;',
    'radiance += ( 1.0 - pisaIn ) * iblRadiance;\n\tradiance += pisaIn * steelRoom * vec3( dot( getLightProbeIrradiance( lightProbe, reflect( - geometryViewDir, geometryNormal ) ), vec3( 0.2126, 0.7152, 0.0722 ) ) ) / PI;',
  );
  swap(
    '#include <lights_fragment_end>',
    `#include <lights_fragment_end>
	{
		PhysicalMaterial rimM = material;
		rimM.roughness = max( 0.05, material.roughness * steelRimSharp );
		// left and right, level with the eye (the rounded corners of posts and pickets, standing up), and
		// above (the rounded edges of handrails and bottom rails, lying along); all a little behind the rail
		for ( int i = 0; i < 3; i ++ ) {
			vec3 rimL = normalize( i == 0 ? vec3( - 1.0, 0.05, - 0.6 ) : i == 1 ? vec3( 1.0, 0.05, - 0.6 ) : vec3( 0.0, 1.0, - 0.5 ) );
			float rimNL = saturate( dot( normal, rimL ) );
			reflectedLight.directSpecular += steelRim * rimNL * BRDF_GGX( rimL, geometryViewDir, normal, rimM );
		}
	}`,
  );
}

/**
 * Pisa's files are two-sided with faces wound either way but every normal pointing out; three turns a
 * normal round on a face seen from its back, so those faces lit as if facing in: a joint's arm half as
 * bright as the rail beside it (Tai 2026-12-11 "สีไม่สม่ำเสมอ"). Here a normal is turned only if it faces away from the eye.
 */
export function faceTheEye(shader: THREE.WebGLProgramParametersWithUniforms) {
  const begin = THREE.ShaderChunk.normal_fragment_begin;
  const from = 'normal *= faceDirection;';
  if (!begin.includes(from)) throw new Error('normal_fragment_begin changed');
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <normal_fragment_begin>',
    begin.replace(from, 'normal *= dot( normal, vViewPosition ) < 0.0 ? - 1.0 : 1.0;'),
  );
}

/** The black steel, or (with `tint`, a Pisa colour's '#rrggbb', and its metalness) that colour on the steel's surface. */
export function steelMaterial(tint?: string, metal = 1): THREE.MeshPhysicalMaterial {
  const key = tint ? `${tint}|${metal}` : 'steel';
  const had = mats.get(key);
  if (had) return had;
  const load = (f: string, srgb: boolean) => {
    const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/steel/${f}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  images ??= { steelColor: { value: load('color', true) }, steelRough: { value: load('roughness', false) }, steelNormal: { value: load('normal', false) } };
  const uniforms = {
    ...images,
    steelTint: { value: new THREE.Color(tint ?? '#ffffff').multiplyScalar(tint ? METAL_TONE : 1) },
    steelTile: { value: TILE_M },
    steelShade: { value: SHADE },
  };
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: tint ? metal : 1, // the steel set's metalness image: 1 throughout
    roughness: 1,
    // Pisa's parts are drawn two-sided (their files say so: some faces wind inward); one-sided, the joints'
    // sleeves showed the rail through them (Tai 2026-12-11)
    side: THREE.DoubleSide,
  });
  m.onBeforeCompile = (shader) => {
    lightIndoors(shader);
    faceTheEye(shader);
    railLight(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float steelTile;\nvarying vec3 vTriP;\nvarying vec3 vTriN;\nvarying mat3 vTriB;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
	mat4 triW = modelMatrix;
	#ifdef USE_INSTANCING
		triW = triW * instanceMatrix;
	#endif
	vTriP = ( triW * vec4( position, 1.0 ) ).xyz / steelTile;
	vTriN = mat3( triW ) * normal;
	vTriB = mat3( viewMatrix );`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D steelColor;
uniform sampler2D steelRough;
uniform sampler2D steelNormal;
uniform float steelShade;
uniform vec3 steelTint;
varying vec3 vTriP;
varying vec3 vTriN;
varying mat3 vTriB;
vec3 triW() {
	vec3 w = pow( abs( normalize( vTriN ) ), vec3( 4.0 ) );
	return w / ( w.x + w.y + w.z );
}
vec4 triSample( sampler2D t ) {
	vec3 w = triW();
	return texture2D( t, vTriP.yz ) * w.x + texture2D( t, vTriP.xz ) * w.y + texture2D( t, vTriP.xy ) * w.z;
}`,
      )
      .replace('#include <map_fragment>', tint ? 'diffuseColor.rgb = steelTint;' : 'diffuseColor.rgb = steelShade * triSample( steelColor ).rgb;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = triSample( steelRough ).g;')
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
	{
		vec3 w = triW();
		vec2 tx = texture2D( steelNormal, vTriP.yz ).xy * 2.0 - 1.0;
		vec2 ty = texture2D( steelNormal, vTriP.xz ).xy * 2.0 - 1.0;
		vec2 tz = texture2D( steelNormal, vTriP.xy ).xy * 2.0 - 1.0;
		normal = normalize( normal + vTriB * ( w.x * vec3( 0.0, tx.x, tx.y ) + w.y * vec3( ty.x, 0.0, ty.y ) + w.z * vec3( tz.x, tz.y, 0.0 ) ) );
	}`,
      );
  };
  m.customProgramCacheKey = () => (tint ? 'pisa-tinted' : 'pisa-steel');
  m.userData.uniforms = { ...uniforms, ...railUniforms };
  mats.set(key, m);
  return m;
}
