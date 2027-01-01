"use client";
// Scanned materials (public/library, made by scripts/fetch-library.py) in any
// colour. The colour maps carry only the pattern, so a chosen colour stays true.
// Pictures arrive after the material is in use; `onLibraryLoad` tells the scene.
import * as THREE from "three";
import { brickTiles } from "./pictures";
import { realSurfaces } from "./realism";
import { FLOOR_PATTERNS, floorPattern } from "./floor-patterns";

/** Metres covered by one repeat, as in each meta.json. */
const METRES: Record<string, number> = {
  walnut: 1.8,
  oak: 1.83,
  teak: 1.6,
  herringbone: 3.4,
  planks: 1.7,
  marble_white: 2.4,
  marble_beige: 2.4,
  marble_black: 2.4,
  travertine: 1.8,
  granite: 1.0,
  texture_paint: 2.0,
  brick: 1.8,
  stone: 1.7,
  wallpaper: 1.0,
  stone_sheet: 3.0,
  grasscloth: 0.45,
  linen: 0.24,
  weave: 0.2,
  boucle: 0.45,
  velvet: 0.6,
  leather: 0.3,
  rug: 0.6,
};

type Look = THREE.MeshPhysicalMaterialParameters & { bump?: number };
const POLISHED: Look = { roughness: 0.38, bump: 0.15 };
const WOOD: Look = { roughness: 0.75, bump: 0.6 };
const CLOTH: Look = { roughness: 1, sheen: 0.35, sheenRoughness: 0.6, bump: 0.9 };
const LOOKS: Record<string, Look> = {
  walnut: WOOD,
  oak: WOOD,
  teak: WOOD,
  herringbone: { ...WOOD, roughness: 0.6 },
  planks: { ...WOOD, roughness: 0.65 },
  marble_white: POLISHED,
  marble_beige: POLISHED,
  marble_black: POLISHED,
  travertine: { roughness: 0.6, bump: 0.6 },
  granite: POLISHED,
  texture_paint: { roughness: 1, bump: 0.8 },
  brick: { roughness: 1, bump: 1.2 },
  stone: { roughness: 1, bump: 1.4 },
  wallpaper: { roughness: 1, bump: 0.5 },
  stone_sheet: { roughness: 0.42, bump: 0, clearcoat: 0.3, clearcoatRoughness: 0.34 },
  grasscloth: { roughness: 1, bump: 0.8 },
  linen: CLOTH,
  weave: CLOTH,
  boucle: { ...CLOTH, sheen: 0.6, bump: 1.6 },
  velvet: { ...CLOTH, sheen: 1, sheenRoughness: 0.35, bump: 0.5 },
  leather: { roughness: 0.55, bump: 0.7 },
  rug: { ...CLOTH, bump: 2 },
};

const listeners = new Set<() => void>();
/** Called whenever a picture or model has arrived. Returns the unsubscribe. */
export function onLibraryLoad(f: () => void): () => void {
  listeners.add(f);
  return () => void listeners.delete(f);
}
export const libraryLoaded = () => listeners.forEach((f) => f());

/** Pictures still on their way. */
let waiting = 0;
export const libraryBusy = () => waiting > 0;

/** Decoded away from the page's own thread, so nothing stops when it goes to the graphics card. */
async function decoded(url: string): Promise<THREE.Texture> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const t = new THREE.Texture(await createImageBitmap(await r.blob(), { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" }));
  t.flipY = false; // turned over while decoding
  t.needsUpdate = true;
  return t;
}

const textures = new Map<string, Promise<THREE.Texture | null>>();
function texture(name: string, map: "color" | "normal" | "rough"): Promise<THREE.Texture | null> {
  // the scanned white marble is grey and patchy; veined.jpg is painted from it
  const file = name === "marble_white" && map === "color" ? "veined" : map;
  const url = `/library/materials/${name}/${file}.jpg`;
  let p = textures.get(url);
  if (!p) {
    waiting++;
    p = decoded(url)
      .then((t) => {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        if (map === "color") t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })
      .catch(() => {
        textures.delete(url); // try again next time
        return null;
      })
      .finally(() => {
        waiting--;
      });
    textures.set(url, p);
  }
  return p;
}

/** Colour maps are stored at 1/1.6 so that light parts are not cut off. */
const HEADROOM = 1.6;

let turf: THREE.MeshStandardMaterial | undefined;
/** Both the landscape and placed lawns use the same local scan. Keep a
 * procedural fallback while the library textures decode. */
export function grassMaterial(): THREE.MeshStandardMaterial {
  if (turf) return turf;
  const fallback = realSurfaces().grass;
  const m = new THREE.MeshStandardMaterial({ map: fallback.map, bumpMap: fallback.bump, bumpScale: 0.7, roughness: 1 });
  turf = m;
  void Promise.all([texture("garden", "color"), texture("garden", "normal")]).then(([map, normal]) => {
    if (map) {
      m.map = map;
      m.color.set("#98c97b");
    }
    if (normal) {
      m.bumpMap = null;
      m.normalMap = normal;
      m.normalScale.setScalar(0.62);
    }
    m.needsUpdate = true;
    libraryLoaded();
  });
  return m;
}

/**
 * A floor that mirrors the room it is in: the room's picture (RoomProbe) is
 * projected onto the real walls instead of a sphere far away.
 */
export function mirrorRoom(m: THREE.MeshPhysicalMaterial, low: THREE.Vector3, high: THREE.Vector3, eye: THREE.Vector3): THREE.MeshPhysicalMaterial {
  const c = m.clone();
  c.roughness *= 0.6;
  // A polished stone or sealed tile has a thin, smoother layer over the
  // rough base. Leave timber, textured finishes and existing glazes alone.
  if (m.roughness <= 0.45 && !m.clearcoat && !m.metalness) {
    c.clearcoat = 0.91;
    c.clearcoatRoughness = Math.max(0.095, c.roughness * 0.6);
  }
  const u = { roomLow: { value: low }, roomHigh: { value: high }, roomEye: { value: eye } };
  c.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoom;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vRoom;\nuniform vec3 roomLow;\nuniform vec3 roomHigh;\nuniform vec3 roomEye;")
      .replace(
        "#include <envmap_physical_pars_fragment>",
        THREE.ShaderChunk.envmap_physical_pars_fragment.replace(
          "reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );",
          `$&
          // Intersect the reflected ray with the room before sampling the probe.
          vec3 safeDir = mix(reflectVec, vec3(1e-6), lessThan(abs(reflectVec), vec3(1e-6)));
          vec3 wall = max((roomHigh - vRoom) / safeDir, (roomLow - vRoom) / safeDir);
          reflectVec = normalize(vRoom + reflectVec * max(0.0, min(min(wall.x, wall.y), wall.z)) - roomEye);`,
        ),
      );
  };
  c.customProgramCacheKey = () => "mirror-room";
  return c;
}

const cache = new Map<string, THREE.MeshPhysicalMaterial>();

/** Shared material; do not dispose. Unknown names give plain paint. */
export function libraryMaterial(name: string, color: string, extra: {
  polish?: boolean;
  /** The shape brings its own texture coordinates, in repeats of userData.metres. */
  own?: boolean;
  /** Lay horizontal stone courses continuously across separate wall pieces. */
  coursed?: boolean;
} = {}): THREE.MeshPhysicalMaterial {
  const key = `${name}|${color}|${extra.polish ? 1 : 0}${extra.own ? "o" : ""}${extra.coursed ? "c" : ""}`;
  const known = cache.get(key);
  if (known) return known;
  if (name === "tile") return brickTiles(color);
  const { bump = 1, ...look } = LOOKS[name] ?? {};
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.9, ...look, color });
  if (look.sheen) m.sheenColor = new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.35);
  cache.set(key, m);
  if (name === "metal") {
    m.metalness = 1;
    m.roughness = 0.3;
    return m;
  }
  if (name === "vitrified") {
    m.roughness = 0.14;
    m.clearcoat = 0.5;
    m.clearcoatRoughness = 0.05;
    return m;
  }
  if (FLOOR_PATTERNS.has(name)) {
    // drawn in its colour, so the material itself stays white
    const p = floorPattern(name, color);
    m.color.set("#ffffff");
    m.map = p.map;
    m.bumpMap = p.bump;
    m.bumpScale = p.depth;
    m.roughness = p.roughness;
    m.userData[extra.own ? "metres" : "project"] = p.metres;
    return m;
  }
  if (!METRES[name]) {
    const s = realSurfaces().plaster;
    m.map = s.map;
    m.bumpMap = extra.polish ? null : (s.bump ?? null);
    m.bumpScale = 0.08;
    m.roughness = extra.polish ? 0.45 : 0.92;
    m.userData[extra.own ? "metres" : "project"] = s.metres;
    return m;
  }
  m.userData[extra.own ? "metres" : "project"] = METRES[name];
  m.userData.vary = !extra.own && !extra.coursed;
  if (extra.coursed) m.userData.upright = m.userData.coursed = true;
  void Promise.all([texture(name, "color"), texture(name, "normal"), texture(name, "rough")]).then(([map, normal, rough]) => {
    if (map) {
      m.map = map;
      m.color.multiplyScalar(HEADROOM);
    }
    if (normal) {
      m.normalMap = normal;
      m.normalScale.set(bump, bump);
    }
    if (rough) m.roughnessMap = rough;
    m.needsUpdate = true;
    libraryLoaded();
  });
  return m;
}

const plainCache = new Map<string, THREE.MeshStandardMaterial>();
/** A flat colour that glows: lamp shades, hidden light strips. */
export function glowMaterial(color: string, strength: number): THREE.MeshStandardMaterial {
  const key = `${color}|${strength}`;
  let m = plainCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: "#000000", emissive: color, emissiveIntensity: strength, side: THREE.DoubleSide });
    plainCache.set(key, m);
  }
  return m;
}
