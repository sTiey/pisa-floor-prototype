import * as THREE from 'three';
import { isBalcony } from '../plan/balcony';
import type { Plan } from '../plan/types';
import { BEAM, lightGrid, MAX_PER_ROOM, roomLights, roomMap, SHINE_FAR_MM, SHINE_MAX, SHINE_NEAR_MM, SPILL, type Downlight, type RoomLight } from './downlights';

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
/** A face lower than this (m), facing up, is a floor: its light comes off the grid (lightGrid); higher (a stair tread), light by light. */
const FLOOR_TOP_M = 0.06;
/**
 * Nearer a downlight than this (m), a face takes no more of its light (Tai 2026-12-11: a stair's top treads,
 * high and close under the lights, glared white). Floors, ~2.5 m below, never come this near.
 */
const NEAR_M = 1.5;
/** The room's light thrown back on what stands, at the floor against higher up, and the height (m) it is full by. */
const FOOT = 0.55;
const FOOT_H_M = 1.6;
/** The floor's face above the plan, where the grid's floor light is worked out (m): a tile's thickness. */
const FLOOR_FACE_M = 0.01;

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
/** One number a texel, blended between texels as read (half float: filtered on every WebGL 2 device). */
function smoothTexture(data: Float32Array, w: number, h: number) {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const t = new THREE.DataTexture(half, w, h, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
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
  /** Per light: x, z (world m), strength, its room (as in the room map). */
  pisaLights: { value: floatTexture(new Float32Array(4), 1, 1) },
  /** The floors' light grid (downlights.ts lightGrid): the light on a floor, blended between cells. */
  pisaFloorLight: { value: smoothTexture(new Float32Array(1), 1, 1) },
  /** Per cell, SHINE_MAX light numbers (4 a texel, a cell's texels side by side); -1 after the last. */
  pisaLists: { value: floatTexture(new Float32Array(4).fill(-1), 1, 1) },
  /** The grid's corner (plan x, y in m) and 1 / its size (m); its size in cells. */
  pisaGridXform: { value: new THREE.Vector4(0, 0, 1, 1) },
  pisaGridSize: { value: new THREE.Vector2(1, 1) },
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
  const all: RoomLight[] = [];
  lists.forEach((list, i) => {
    firsts[(i + 1) * 4] = k;
    firsts[(i + 1) * 4 + 1] = list.length;
    for (const l of list) {
      lights.set([l.x / 1000, -l.y / 1000, l.strength, i + 1], k * 4);
      all.push({ ...l, room: i + 1 });
      k++;
    }
  });
  const grid = lightGrid(map, all, ceilM - FLOOR_FACE_M);
  u.pisaRoomMap.value.dispose();
  u.pisaLights.value.dispose();
  u.pisaRooms.value.dispose();
  u.pisaFloorLight.value.dispose();
  u.pisaLists.value.dispose();
  u.pisaRoomMap.value = byteTexture(map.data, map.w, map.h);
  u.pisaLights.value = floatTexture(lights, lw, lh);
  u.pisaRooms.value = floatTexture(firsts, rooms.length + 1, 1);
  u.pisaFloorLight.value = smoothTexture(grid.floor, grid.w, grid.h);
  u.pisaLists.value = floatTexture(grid.lists, (grid.w * SHINE_MAX) / 4, grid.h);
  u.pisaGridXform.value.set(grid.minX / 1000, grid.minY / 1000, 1000 / (grid.w * grid.cellMm), 1000 / (grid.h * grid.cellMm));
  u.pisaGridSize.value.set(grid.w, grid.h);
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
#define PISA_FLOOR_TOP ${FLOOR_TOP_M.toFixed(3)}
#define PISA_NEAR2 ${(NEAR_M * NEAR_M).toFixed(3)}
#define PISA_OVER_M 1.500
#define PISA_FOOT ${FOOT.toFixed(3)}
#define PISA_FOOT_H ${FOOT_H_M.toFixed(3)}
#define PISA_SHINE_MAX ${SHINE_MAX}
#define PISA_SHINE_NEAR ${(SHINE_NEAR_MM / 1000).toFixed(3)}
#define PISA_SHINE_FAR ${(SHINE_FAR_MM / 1000).toFixed(3)}
uniform float pisaOn;
uniform sampler2D pisaRoomMap;
uniform vec4 pisaMapXform;
uniform sampler2D pisaLights;
uniform sampler2D pisaRooms;
uniform sampler2D pisaFloorLight;
uniform sampler2D pisaLists;
uniform vec4 pisaGridXform;
uniform vec2 pisaGridSize;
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

/**
 * One downlight, `pisaL` (x, z, strength, room), through three's own light model: its highlight on a glossy
 * face, times `weight`, and (with `diffuse`) the light it throws on the face.
 */
const ONE_LIGHT = (weight: string, diffuse: boolean) => /* glsl */ `
		vec3 pisaTo = ( viewMatrix * vec4( pisaL.x, pisaLampY, pisaL.y, 1.0 ) ).xyz - geometryPosition;
		float pisaD2 = max( dot( pisaTo, pisaTo ), 0.04 );
		directLight.direction = pisaTo * inversesqrt( pisaD2 );
		float pisaCos = max( dot( - directLight.direction, pisaDown ), 0.0 );
		float pisaBeam = ( 1.0 - PISA_SPILL ) * pow( pisaCos, PISA_BEAM ) + PISA_SPILL * pisaCos; // downlights.ts beam()
		directLight.color = pisaColor * ( pisaL.z * pisaGain * pisaBeam / max( pisaD2, PISA_NEAR2 ) );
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
		reflectedLight.directSpecular += ( ${weight} ) * pisaIrr * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, pisaM ) * material.multiScatteringCompensation * pow2( pisaA / pisaA2 );${
      diffuse
        ? `
		vec3 pisaH = normalize( directLight.direction + geometryViewDir );
		vec3 pisaF = F_Schlick( material.specularColor, material.specularF90, saturate( dot( geometryViewDir, pisaH ) ) );
		reflectedLight.directDiffuse += pisaIrr * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - pisaF );`
        : ''
    }`;

/**
 * The room's downlights. A floor (facing up, at floor height) takes them off the grid (downlights.ts
 * lightGrid): the light falling on it read off, blended between cells, and the highlights of the lights
 * near where the eye's ray, bounced off it, meets the ceiling, fading out with distance from that point.
 * Anything else (walls, columns, a stair's treads), light by light, every light of its room.
 */
const DOWNLIGHTS = /* glsl */ `
#if defined( RE_Direct )
if ( pisaIn > 0.5 ) {
	vec3 pisaDown = normalize( ( viewMatrix * vec4( 0.0, - 1.0, 0.0, 0.0 ) ).xyz );
	vec3 pisaUp = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
	// a stair's last treads are level with the ceiling or past it: the light of its room would come in flat and
	// leave them black. They are lit as from a lamp PISA_OVER_M over them, as the stairwell's own light does
	float pisaLampY = max( pisaCeil, vPisaWorld.y + PISA_OVER_M * max( smoothstep( 0.5, 0.9, pisaUp.y ), smoothstep( pisaCeil - 0.1, pisaCeil + 0.3, vPisaWorld.y ) ) );
	if ( pisaUp.y > 0.9 && vPisaWorld.y < PISA_FLOOR_TOP ) {
		vec3 pisaNw = inverseTransformDirection( geometryNormal, viewMatrix );
		vec2 pisaG = ( vec2( vPisaWorld.x, - vPisaWorld.z ) - pisaGridXform.xy ) * pisaGridXform.zw;
		float pisaE = texture2D( pisaFloorLight, pisaG ).r;
		vec3 pisaFv = F_Schlick( material.specularColor, material.specularF90, saturate( dot( geometryNormal, geometryViewDir ) ) );
		reflectedLight.directDiffuse += pisaColor * ( pisaGain * pisaE * saturate( pisaNw.y ) ) * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - pisaFv );
		// which lights it can mirror, found along the flat floor's reflection (pisaUp, not the relief's): with the
		// relief, each pixel's ray landed on a different spot of the ceiling, either side of a cell's edge or of
		// the lights' fading distance, and a highlight's edge broke into dots that crawled as the view turned
		// (Tai 2026-12-11); the relief still shapes the highlight itself (BRDF_GGX in ONE_LIGHT)
		vec3 pisaRw = reflect( - inverseTransformDirection( geometryViewDir, viewMatrix ), pisaUp );
		if ( pisaRw.y > 0.01 ) {
			vec2 pisaQ = vPisaWorld.xz + pisaRw.xz * ( ( pisaCeil - vPisaWorld.y ) / pisaRw.y );
			vec2 pisaQg = ( vec2( pisaQ.x, - pisaQ.y ) - pisaGridXform.xy ) * pisaGridXform.zw;
			if ( all( greaterThanEqual( pisaQg, vec2( 0.0 ) ) ) && all( lessThan( pisaQg, vec2( 1.0 ) ) ) ) {
				ivec2 pisaC = ivec2( pisaQg * pisaGridSize );
				for ( int k = 0; k < PISA_SHINE_MAX; k ++ ) {
					float pisaId = texelFetch( pisaLists, ivec2( pisaC.x * ( PISA_SHINE_MAX / 4 ) + k / 4, pisaC.y ), 0 )[ k % 4 ];
					if ( pisaId < 0.0 ) break;
					int j = int( pisaId + 0.5 );
					vec4 pisaL = texelFetch( pisaLights, ivec2( j % PISA_ROW, j / PISA_ROW ), 0 );
					if ( abs( pisaL.w - pisaRoom ) > 0.5 ) continue;
					float pisaW = 1.0 - smoothstep( PISA_SHINE_NEAR, PISA_SHINE_FAR, distance( pisaL.xy, pisaQ ) );
					if ( pisaW <= 0.0 ) continue;
${ONE_LIGHT('pisaW', false)}
				}
			}
		}
	} else {
		vec4 pisaRange = texelFetch( pisaRooms, ivec2( int( pisaRoom ), 0 ), 0 );
		int pisaFirst = int( pisaRange.x + 0.5 );
		int pisaCount = int( pisaRange.y + 0.5 );
		for ( int i = 0; i < PISA_MAX; i ++ ) {
			if ( i >= pisaCount ) break;
			int j = pisaFirst + i;
			vec4 pisaL = texelFetch( pisaLights, ivec2( j % PISA_ROW, j / PISA_ROW ), 0 );
${ONE_LIGHT('1.0', true)}
		}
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
// the room's light thrown back, less low down on what stands (walls, a stair's sides, cabinets): the light
// comes from the ceiling and the floor hides the low part of the room from most of it (Tai 2026-12-11: the
// plaster read flat, the same from floor to ceiling); floors and treads, facing up, as they were
begin = swap(
  begin,
  'irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );',
  `float pisaUpW = saturate( inverseTransformDirection( geometryNormal, viewMatrix ).y );
	float pisaLow = mix( mix( PISA_FOOT, 1.0, smoothstep( 0.0, PISA_FOOT_H, vPisaWorld.y ) ), 1.0, pisaUpW );
	irradiance += pisaIn * pisaLow * getLightProbeIrradiance( lightProbe, geometryNormal );`,
);

let maps = THREE.ShaderChunk.lights_fragment_maps;
maps = swap(maps, 'iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += ( 1.0 - pisaIn ) * getIBLIrradiance( geometryNormal );');
maps = swap(maps, 'radiance += iblRadiance;', 'radiance += ( 1.0 - pisaIn ) * iblRadiance;');

/** Makes a standard material take inside light inside and outside light outside (see above). */
export function lightIndoors(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, interiorUniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPisaWorld;')
    // an instanced part (the rail's): where the instance stands, as project_vertex puts it (without, every
    // instance read as standing at its part's own origin, by the plan's corner: in a room or out by chance)
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n#ifdef USE_INSTANCING\n\tvPisaWorld = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;\n#else\n\tvPisaWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\n#endif',
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <lights_fragment_begin>', `${WHICH_ROOM}\n${begin}`)
    .replace('#include <lights_fragment_maps>', maps);
}

THREE.MeshStandardMaterial.prototype.onBeforeCompile = lightIndoors;
