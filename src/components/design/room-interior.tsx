"use client";
// Draws the interior design of one room: walls, floor, false ceiling,
// curtains and lamps. The furniture itself is on the plan (Objects3D).
import * as React from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import type { FloorPlan, Room, RoomDesign } from "@/lib/types";
import { pointInPolygon } from "@/lib/geometry";
import { centroid, type Box, type Heights } from "@/components/plan3d/model";
import { libraryBusy, libraryMaterial, mirrorRoom, onLibraryLoad } from "@/components/plan3d/library";
import { LightMixer, drawSide, dueShadows, ease, wantShadows } from "@/components/plan3d/light-fade";
import { LibraryModel } from "@/components/plan3d/library-model";
import { Merged } from "@/components/plan3d/merged";
import { WalkFloor } from "@/components/plan3d/walk-light";
import { TONE, ceilingPlan, ceilingSurfaces, curtainParts, featureOf, globeParts, globeSpot, lampSpot, floorGeometry, haloMaterial, roomFaces, wallSurfaces } from "@/components/plan3d/room-surfaces";

/** Height of the camera that photographs a room for its light. */
const EYE = 1.45;
/** How much of the light found in a room it gives back, and a little extra from the lamps' shades. */
const BOUNCE = 0.30;
const FILL = 0.06;
const probeAt = (room: Room) => {
  const c = centroid(room.polygon);
  return pointInPolygon(c, room.polygon) ? c : room.polygon[0];
};

export function RoomInterior({ plan, room, design, pieces, z, top, heights }: { z: number; plan: FloorPlan; room: Room; design: RoomDesign; pieces: Box[]; top: number; heights: Heights }) {
  const model = React.useMemo(() => {
    const ceiling = ceilingPlan(room, design, top);
    const walls = wallSurfaces(roomFaces(pieces, room, top), design, featureOf(plan, room, design));
    const roof = ceilingSurfaces(room, design, ceiling, top);
    const globes = design.light.fixture === "globes" ? globeSpot(plan, room, probeAt(room)) : null;
    const lamp = globes ? globeParts(globes.at, globes.low, ceiling.inner && !pointInPolygon(globes.at, ceiling.inner) ? ceiling.low : top, TONE[design.light.tone]) : [];
    return { parts: [...lamp, ...walls.parts, ...roof.parts, ...curtainParts(plan, room, design, ceiling.low, heights)], halos: [...walls.halos, ...roof.halos], low: ceiling.low };
  }, [plan, room, design, pieces, top, heights]);
  const floor = React.useMemo(() => {
    if (!design.floor) return null;
    const shared = libraryMaterial(design.floor.material, design.floor.color, { polish: true });
    return { shared, geometry: floorGeometry(room, design.floor.material, (shared.userData.project as number) ?? 2) };
  }, [design.floor, room]);
  // the scanned pictures arrive later, so the mirroring copy is made again then
  const [loaded, setLoaded] = React.useState(0);
  React.useEffect(() => onLibraryLoad(() => setLoaded((n) => n + 1)), []);
  const base = floor?.shared;
  const reflection = React.useContext(WalkFloor);
  const mirror = React.useMemo(() => {
    if (!base || loaded < 0) return null;
    const xs = room.polygon.map((p) => p.x);
    const ys = room.polygon.map((p) => p.y);
    const eye = probeAt(room);
    const mat = mirrorRoom(base, new THREE.Vector3(Math.min(...xs), z, -Math.max(...ys)), new THREE.Vector3(Math.max(...xs), z + top, -Math.min(...ys)), new THREE.Vector3(eye.x, z + EYE, -eye.y));
    if (reflection?.elevation === z) reflection.bind(mat);
    return mat;
  }, [base, loaded, room, z, top, reflection]);
  const get = useThree((x) => x.get);
  React.useEffect(() => {
    // a new kind of floor: its program is built before it is drawn
    if (mirror) get().scene.userData.prepare = true;
    return () => mirror?.dispose();
  }, [mirror, get]);
  React.useEffect(() => () => model.halos.forEach((g) => g.dispose()), [model]);
  React.useEffect(() => () => floor?.geometry.dispose(), [floor]);
  const at = lampSpot(plan, room, probeAt(room));
  // over an island hang its own lamps
  const own = design.light.fixture === "pendant" && (plan.objects ?? []).some((o) => o.item === "island" && pointInPolygon(o, room.polygon));
  const halo = haloMaterial(TONE[design.light.tone], 1.9);
  return (
    <group>
      <Merged parts={model.parts} />
      {model.halos.map((g, i) => (
        <mesh key={i} geometry={g} material={halo} />
      ))}
      {floor && (
        <>
          <mesh geometry={floor.geometry} material={mirror ?? floor.shared} position={[0, 0.014, 0]} receiveShadow />
          <Joints room={room} color={design.floor!.color} />
        </>
      )}
      {!own && (design.light.fixture === "pendant" || design.light.fixture === "chandelier") && (
        <LibraryModel name={design.light.fixture === "chandelier" ? "Chandelier_02" : "modern_ceiling_lamp_01"} position={[at.x, top - 0.005, -at.y]} height={design.light.fixture === "chandelier" ? 0.72 : 0.8} hang cast={false} />
      )}
    </group>
  );
}

/** The joint filler seen between stone slabs. */
function Joints({ room, color }: { room: Room; color: string }) {
  const geometry = React.useMemo(() => new THREE.ShapeGeometry(new THREE.Shape(room.polygon.map((q) => new THREE.Vector2(q.x, q.y)))), [room]);
  React.useEffect(() => () => geometry.dispose(), [geometry]);
  const c = React.useMemo(() => new THREE.Color(color).multiplyScalar(0.55), [color]);
  return (
    <mesh geometry={geometry} position={[0, 0.0125, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <meshStandardMaterial color={c} roughness={0.9} />
    </mesh>
  );
}

/** Draws again when a picture or model has arrived. */
export function LibraryWatch() {
  const get = useThree((s) => s.get);
  React.useEffect(
    () =>
      onLibraryLoad(() => {
        const { scene } = get();
        wantShadows(scene);
        scene.userData.redraw = 30;
        scene.userData.relight = true;
        scene.userData.prepare = true;
      }),
    [get],
  );
  return null;
}

/** Seconds in which the light of one room turns into that of the next. */
const FADE = 0.8;
/** Rooms whose light is kept (about 17 MB each on the graphics card). */
const KEEP = 6;

/** The lamps, as `RoomLights` offers them to whoever photographs a room. */
export interface Lamps {
  /** Lights the lamps as if you stood in this room; null puts them back. */
  aim: (room: string | null) => void;
  /** Lamps are fading right now. */
  busy: () => boolean;
}

/** A room being photographed: twelve sides (two rounds, the second with the light of the first), one per frame. */
interface Job {
  room: Room;
  step: number;
  first: THREE.WebGLCubeRenderTarget | null;
  /** Not the room you are in: made ahead while the picture stands still. */
  ahead: boolean;
}

/**
 * Light that bounces around the room. The room is photographed in all
 * directions from its middle and that picture lights everything in it, so
 * walls colour each other, glossy floors mirror the room and hidden strips
 * really light the ceiling. The pictures are kept, those of the rooms around
 * you are taken while you stand still, and the light turns softly from one
 * into the next, so walking through a door neither waits nor blinks.
 */
export function RoomProbe({ plan, z, top }: { plan: FloorPlan; z: number; top: number }) {
  const gl = useThree((x) => x.gl);
  const get = useThree((x) => x.get);
  const rig = React.useMemo(() => {
    // Diffuse room probes can be smaller now that mirrors and polished
    // floors have dedicated views. This also reduces the six-room cache.
    const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    return { camera: new THREE.CubeCamera(0.05, 400, target), target, pmrem: new THREE.PMREMGenerator(gl), mixer: new LightMixer(gl) };
  }, [gl]);
  // what a white-painted room gives back; without it shaded walls turn sky blue
  const fill = React.useRef<THREE.HemisphereLight>(null);
  const state = React.useRef({
    sky: null as THREE.Texture | null,
    strength: 0.5,
    skyLight: null as THREE.WebGLCubeRenderTarget | null,
    lights: new Map<string, THREE.WebGLCubeRenderTarget>(),
    room: null as Room | null,
    wait: 0,
    job: null as Job | null,
    /** What the light is turning into, and how far it is. */
    goal: null as THREE.WebGLCubeRenderTarget | null,
    t: 1,
    from: { env: 0, fill: 0 },
    to: { env: 0, fill: 0 },
    still: 0,
    /** Set while the graphics card works on the last side. */
    sent: null as WebGLSync | null,
    last: new THREE.Matrix4(),
  });
  React.useEffect(() => {
    const s = state.current;
    return () => {
      const { scene } = get();
      (scene.userData.lamps as Lamps | undefined)?.aim(null);
      if (rig.mixer.texture && scene.environment === rig.mixer.texture) {
        scene.environment = s.sky;
        scene.environmentIntensity = s.strength;
      }
      for (const l of s.lights.values()) l.dispose();
      s.lights.clear();
      s.job?.first?.dispose();
      s.job = null;
      s.skyLight?.dispose();
      s.skyLight = null;
      s.goal = null;
      s.sky = null;
      rig.mixer.dispose();
      rig.target.dispose();
      rig.pmrem.dispose();
    };
  }, [rig, get]);
  // new furniture or finishes
  React.useEffect(() => {
    get().scene.userData.relight = true;
  }, [get, plan, z, top]);

  useFrame(({ gl, scene, camera }, dt) => {
    const s = state.current;
    const asks = scene.userData as { redraw?: number; relight?: boolean; preparing?: boolean; prepare?: boolean; night?: number; lamps?: Lamps };
    const drop = () => {
      if (s.job?.ahead) asks.lamps?.aim(null);
      s.job?.first?.dispose();
      s.job = null;
    };
    // A probe for a nearby room borrows the lamps. Return them for the photo.
    if (scene.userData.takingPhoto) {
      if (s.job) drop();
      return;
    }
    if (!scene.environment || asks.preparing || asks.prepare !== false) return;
    // the sky is new, or was put back: keep showing the room meanwhile
    const mine = rig.mixer.texture;
    if (scene.environment !== mine && (mine || scene.environment !== s.sky)) {
      s.sky = scene.environment;
      s.strength = scene.environmentIntensity;
      s.skyLight?.dispose();
      s.skyLight = null;
      s.wait = Math.max(s.wait, 2);
      asks.relight = true;
      if (mine) {
        scene.environment = mine;
        scene.environmentIntensity = s.from.env + (s.to.env - s.from.env) * ease(s.t);
      }
    }
    if (asks.relight) {
      asks.relight = false;
      s.wait = Math.max(s.wait, libraryBusy() ? 12 : 3);
      drop();
      // the light shown is a copy, so the old pictures can go
      for (const l of s.lights.values()) l.dispose();
      s.lights.clear();
      s.goal = null;
      s.t = 1;
    }
    const p = { x: camera.position.x, y: -camera.position.z };
    s.room = plan.rooms.find((r) => r.polygon.length >= 3 && pointInPolygon(p, r.polygon)) ?? plan.rooms.find((r) => r.id === s.room?.id) ?? null;
    camera.updateMatrixWorld();
    if (s.last.equals(camera.matrixWorld) && !asks.redraw) s.still++;
    else {
      s.last.copy(camera.matrixWorld);
      s.still = 0;
      // the picture is about to be drawn: hand the lamps back
      if (s.job?.ahead) drop();
    }
    if (s.wait > 0) {
      s.wait--;
      return;
    }
    const here = s.room;
    if (!here) return;
    const night = asks.night ?? 0;
    s.skyLight ??= rig.pmrem.fromCubemap(s.sky as THREE.CubeTexture) as unknown as THREE.WebGLCubeRenderTarget;
    const open = (r: Room) => r.kind === "balcony" || r.kind === "terrace";
    const lit = open(here) ? s.skyLight : s.lights.get(here.id);

    // turn softly into the light of the room you are in
    if (lit && s.goal !== lit) {
      const start = !rig.mixer.texture;
      rig.mixer.begin(lit);
      s.goal = lit;
      s.from = { env: scene.environmentIntensity, fill: fill.current?.intensity ?? 0 };
      s.to = open(here) ? { env: s.strength, fill: 0.55 * (1 - 0.85 * night) } : { env: BOUNCE * (1 - 0.35 * night), fill: plan.designs?.some((d) => d.room_id === here.id) ? FILL * (1 - 0.7 * night) : 0 };
      s.t = start ? 1 : 0;
      if (start) {
        scene.environment = rig.mixer.texture;
        scene.environmentIntensity = s.to.env;
        if (fill.current) fill.current.intensity = s.to.fill;
        asks.redraw = 4;
      }
      // the room you came from longest ago makes way
      if (!open(here)) {
        s.lights.delete(here.id);
        s.lights.set(here.id, lit);
      }
    }
    if (s.goal && s.t < 1) {
      s.t = Math.min(1, s.t + Math.min(dt, 0.06) / FADE);
      const e = ease(s.t);
      rig.mixer.blend(s.goal, e);
      scene.environmentIntensity = s.from.env + (s.to.env - s.from.env) * e;
      if (fill.current) fill.current.intensity = s.from.fill + (s.to.fill - s.from.fill) * e;
      asks.redraw = Math.max(asks.redraw ?? 0, 2);
      return;
    }

    // which room to photograph: this one at once, those around it in quiet moments
    if (!lit) {
      if (s.job && s.job.room.id !== here.id) drop();
      if (!s.job && !asks.lamps?.busy()) s.job = { room: here, step: 0, first: null, ahead: false };
    } else if (!s.job && s.still > 30) {
      const far = (r: Room) => {
        const c = centroid(r.polygon);
        return Math.hypot(c.x - p.x, c.y - p.y);
      };
      const near = plan.rooms.filter((r) => r.polygon.length >= 3 && r.id !== here.id && !open(r)).sort((a, b) => far(a) - far(b)).slice(0, KEEP - 1);
      const next = near.find((r) => !s.lights.has(r.id));
      if (next) {
        s.job = { room: next, step: 0, first: null, ahead: true };
        asks.lamps?.aim(next.id);
      }
    }
    const job = s.job;
    if (!job) return;
    const start = !rig.mixer.texture;
    // one side at a time: a queue on the graphics card would hold up the next step you take
    const card = gl.getContext() as WebGL2RenderingContext;
    if (s.sent) {
      if (!start && card.clientWaitSync(s.sent, 0, 0) === card.TIMEOUT_EXPIRED) return;
      card.deleteSync(s.sent);
      s.sent = null;
    }
    const at = probeAt(job.room);
    // the very first room is done in one go, while the view is still opening
    do {
    rig.camera.position.set(at.x, z + EYE, -at.y);
    const shown = { env: scene.environment, strength: scene.environmentIntensity, fill: fill.current?.intensity ?? 0 };
    scene.environment = (job.first ?? s.skyLight).texture;
    scene.environmentIntensity = job.first ? 1 - 0.35 * night : s.strength * 0.35;
    if (fill.current) fill.current.intensity = plan.designs?.some((d) => d.room_id === job.room.id) ? FILL * (1 - 0.7 * night) : 0;
    dueShadows(gl, scene);
    if (job.step % 7 < 6) drawSide(gl, scene, rig.camera, job.step % 7);
    else {
      const done = rig.pmrem.fromCubemap(rig.target.texture) as unknown as THREE.WebGLCubeRenderTarget;
      if (job.first) {
        s.lights.get(job.room.id)?.dispose();
        s.lights.set(job.room.id, done);
        for (const id of s.lights.keys()) {
          if (s.lights.size <= KEEP) break;
          if (id === here.id || id === job.room.id) continue;
          s.lights.get(id)?.dispose();
          s.lights.delete(id);
        }
        drop();
      } else job.first = done;
    }
    job.step++;
    s.sent = card.fenceSync(card.SYNC_GPU_COMMANDS_COMPLETE, 0);
    card.flush();
    scene.environment = shown.env;
    scene.environmentIntensity = shown.strength;
    if (fill.current) fill.current.intensity = shown.fill;
    } while (start && s.job);
  });
  return <hemisphereLight ref={fill} args={["#fffaf2", "#f5ebdd", 0]} />;
}
