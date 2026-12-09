import * as THREE from 'three';
import { isBalcony } from '../plan/balcony';
import type { Plan } from '../plan/types';
import { BEAM, MAX_PER_ROOM, roomLights, roomMap, SPILL, type Downlight } from './downlights';

/*
 * Two lights that never mix (Tai 2026-12-09): the world's (sun and sky) for what is outside, and the
 * house's own for what is inside. Floors and the inner faces of walls, skirting, columns and cabinets take
 * only the downlights in their own room's ceiling (and the room's light thrown back, the probe), never
 * the sun or the sky, whatever the case: a giant looking into a lit house through its missing ceiling.
 *
 * Every MeshStandardMaterial in the app is patched (the prototype's onBeforeCompile below; reflection.ts
 * calls lightIndoors too, as it has its own): a fragment looks up which room it is in (the room map,
 * a little off its surface along the surface's normal, so the outer face of an outer wall is outside and
 * its inner face inside). In a room: no sun, no sky light, no sky in its reflections; the downlights of
 * that room only (a wall between rooms keeps their lights apart) and the probe. Outside every room: the
 * sun and the sky as before, no probe. Downlights cast no shadows.
 */

const LIGHTS_ROW = 1024;
/** A downlight's face, its radius (m): a 9 cm disc. */
const FACE_R_M = 0.045;

/**
 * The layer of the room as it really stands, which the view's camera never draws: every wall at full
 * height, the ceiling, the downlights' faces. The floor's mirror (reflection.ts) and the probe draw it in
 * place of the walls the view cuts down or lays flat, so what a floor mirrors and the light thrown back
 * never change with how the walls are shown (Tai 2026-12-09).
 */
export const UNSEEN = 1;

function byteTexture(data: Uint8Array, w: number, h: number) {
  const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}
function floatTexture(data: Float32Array, w: number, h: number) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/** Shared by every patched material: set once, seen by all. */
export const interiorUniforms = {
  /** 0: everything lit by the world as before (the quote's pictures); 1: rooms lit from inside. */
  pisaOn: { value: 0 },
  pisaRoomMap: { value: byteTexture(new Uint8Array(1), 1, 1) },
  /** The map's corner (plan x, y in m) and 1 / its size (m). */
  pisaMapXform: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Per light: x, z (world m), strength. */
  pisaLights: { value: floatTexture(new Float32Array(4), 1, 1) },
  /** Per room (index = place in the plan + 1): its first light, how many. */
  pisaRooms: { value: floatTexture(new Float32Array(4), 1, 1) },
  /** Height of the lights (m). */
  pisaCeil: { value: 2.58 },
  pisaColor: { value: new THREE.Color(1, 1, 1) },
  /** The floor's mean light from its room's downlights. */
  pisaGain: { value: 1 },
  /** How far off its surface a fragment looks up its room (m): more than a cell of the map. */
  pisaReach: { value: 0.05 },
};

/**
 * Lays out the rooms' downlights and the room map for a plan: the lights at `ceilM`, a room reaching
 * `growMm` past its outline (its walls' thickness: the floor under its doorways, its walls' tops).
 */
export function setIndoors(plan: Plan, ceilM: number, growMm: number): Downlight[] {
  const u = interiorUniforms;
  // a balcony is outside: no ceiling, no downlights, the sun and the sky (Tai 2026-12-09: two lights apart)
  const rooms = plan.rooms.filter((r) => !isBalcony(r));
  const map = roomMap(rooms, growMm, 512, 10, plan.rooms.filter(isBalcony));
  const lists = rooms.map((r) => roomLights(r.poly, r.holes ?? [], ceilM));
  const total = lists.reduce((n, l) => n + l.length, 0);
  const lw = Math.max(1, Math.min(LIGHTS_ROW, total)), lh = Math.max(1, Math.ceil(total / LIGHTS_ROW));
  const lights = new Float32Array(lw * lh * 4);
  const firsts = new Float32Array((rooms.length + 1) * 4);
  let k = 0;
  lists.forEach((list, i) => {
    firsts[(i + 1) * 4] = k;
    firsts[(i + 1) * 4 + 1] = list.length;
    for (const l of list) {
      lights.set([l.x / 1000, -l.y / 1000, l.strength], k * 4);
      k++;
    }
  });
  u.pisaRoomMap.value.dispose();
  u.pisaLights.value.dispose();
  u.pisaRooms.value.dispose();
  u.pisaRoomMap.value = byteTexture(map.data, map.w, map.h);
  u.pisaLights.value = floatTexture(lights, lw, lh);
  u.pisaRooms.value = floatTexture(firsts, rooms.length + 1, 1);
  u.pisaMapXform.value.set(map.minX / 1000, map.minY / 1000, 1000 / (map.w * map.cellMm), 1000 / (map.h * map.cellMm));
  u.pisaReach.value = 0.03 + (1.5 * map.cellMm) / 1000;
  u.pisaCeil.value = ceilM;
  u.pisaOn.value = 1;
  return lists.flat();
}

/** Replaces `from` in three's shader text, or says (once) that three has changed it. */
function swap(src: string, from: string, to: string): string {
  if (src.includes(from)) return src.replace(from, to);
  console.warn(`interiorLight: three changed its light code ("${from}"); inside and outside light may mix`);
  return src;
}

const HEAD = /* glsl */ `
#define PISA_BEAM ${BEAM.toFixed(1)}
#define PISA_SPILL ${SPILL.toFixed(3)}
#define PISA_MAX ${MAX_PER_ROOM}
#define PISA_ROW ${LIGHTS_ROW}
#define PISA_FACE_R ${FACE_R_M.toFixed(3)}
uniform float pisaOn;
uniform sampler2D pisaRoomMap;
uniform vec4 pisaMapXform;
uniform sampler2D pisaLights;
uniform sampler2D pisaRooms;
uniform float pisaCeil;
uniform vec3 pisaColor;
uniform float pisaGain;
uniform float pisaReach;
varying vec3 vPisaWorld;`;

/** Which room the fragment is in (0: none), a little off its surface along its normal. */
const WHICH_ROOM = /* glsl */ `
float pisaRoom = 0.0;
if ( pisaOn > 0.5 ) {
	vec3 pisaN = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
	vec3 pisaP = vPisaWorld + pisaN * pisaReach;
	vec2 pisaUv = ( vec2( pisaP.x, - pisaP.z ) - pisaMapXform.xy ) * pisaMapXform.zw;
	if ( all( greaterThanEqual( pisaUv, vec2( 0.0 ) ) ) && all( lessThanEqual( pisaUv, vec2( 1.0 ) ) ) )
		pisaRoom = floor( texture2D( pisaRoomMap, pisaUv ).r * 255.0 + 0.5 );
}
float pisaIn = pisaRoom > 0.5 ? 1.0 : 0.0;`;

/** The room's downlights, through three's own light model (diffuse and the highlight on a glossy face). */
const DOWNLIGHTS = /* glsl */ `
#if defined( RE_Direct )
if ( pisaIn > 0.5 ) {
	vec4 pisaRange = texelFetch( pisaRooms, ivec2( int( pisaRoom ), 0 ), 0 );
	int pisaFirst = int( pisaRange.x + 0.5 );
	int pisaCount = int( pisaRange.y + 0.5 );
	vec3 pisaDown = normalize( ( viewMatrix * vec4( 0.0, - 1.0, 0.0, 0.0 ) ).xyz );
	for ( int i = 0; i < PISA_MAX; i ++ ) {
		if ( i >= pisaCount ) break;
		int j = pisaFirst + i;
		vec4 pisaL = texelFetch( pisaLights, ivec2( j % PISA_ROW, j / PISA_ROW ), 0 );
		vec3 pisaTo = ( viewMatrix * vec4( pisaL.x, pisaCeil, pisaL.y, 1.0 ) ).xyz - geometryPosition;
		float pisaD2 = max( dot( pisaTo, pisaTo ), 0.04 );
		directLight.direction = pisaTo * inversesqrt( pisaD2 );
		float pisaCos = max( dot( - directLight.direction, pisaDown ), 0.0 );
		float pisaBeam = ( 1.0 - PISA_SPILL ) * pow( pisaCos, PISA_BEAM ) + PISA_SPILL * pisaCos; // downlights.ts beam()
		directLight.color = pisaColor * ( pisaL.z * pisaGain * pisaBeam / pisaD2 );
		float pisaNL = saturate( dot( geometryNormal, directLight.direction ) );
		vec3 pisaIrr = pisaNL * directLight.color;
		// The downlight's face is a disc PISA_FACE_R across, not a point: its highlight is three's GGX
		// widened as a small sphere light's (Karis 2013, normalised so its light stays the same), so every
		// surface shows the same light its own way, a polished floor a small bright disc, a rough one a
		// soft glow. Worked out here, smooth as the view moves (a picture of the face in the floor's mirror,
		// a few very bright pixels, flickered); the mirror keeps the walls and the ceiling.
		// (the faces drawn into the floor's mirror instead, a few very bright pixels sampled over a rough
		// floor's wide blur, came out speckled and flickered as the view moved, Tai 2026-12-09)
		PhysicalMaterial pisaM = material;
		float pisaA = pow2( material.roughness );
		float pisaA2 = saturate( pisaA + PISA_FACE_R / ( 2.0 * sqrt( pisaD2 ) ) );
		pisaM.roughness = sqrt( pisaA2 );
		reflectedLight.directSpecular += pisaIrr * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, pisaM ) * material.multiScatteringCompensation * pow2( pisaA / pisaA2 );
		vec3 pisaH = normalize( directLight.direction + geometryViewDir );
		vec3 pisaF = F_Schlick( material.specularColor, material.specularF90, saturate( dot( geometryViewDir, pisaH ) ) );
		reflectedLight.directDiffuse += pisaIrr * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - pisaF );
	}
}
#endif
`;

const outsideOnly = (call: string) => `${call}\n\t\tdirectLight.color *= 1.0 - pisaIn;`;

let begin = THREE.ShaderChunk.lights_fragment_begin;
for (const call of [
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  'getSpotLightInfo( spotLight, geometryPosition, directLight );',
])
  begin = swap(begin, call, outsideOnly(call));
begin = swap(begin, '#if defined( RE_IndirectDiffuse )', `${DOWNLIGHTS}\n#if defined( RE_IndirectDiffuse )`);
begin = swap(begin, 'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', 'irradiance += pisaIn * getLightProbeIrradiance( lightProbe, geometryNormal );');

let maps = THREE.ShaderChunk.lights_fragment_maps;
maps = swap(maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += ( 1.0 - pisaIn ) * getIBLIrradiance( geometryNormal );');
maps = swap(maps, 'radiance += iblRadiance;', 'radiance += ( 1.0 - pisaIn ) * iblRadiance;');

/** Makes a standard material take inside light inside and outside light outside (see above). */
export function lightIndoors(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, interiorUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPisaWorld;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n\tvPisaWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <lights_fragment_begin>', `${WHICH_ROOM}\n${begin}`)
    .replace('#include <lights_fragment_maps>', maps);
}

THREE.MeshStandardMaterial.prototype.onBeforeCompile = lightIndoors;
