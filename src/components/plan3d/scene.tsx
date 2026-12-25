"use client";
// The WebGL scene. Loaded only in the browser (see plan-3d-view.tsx).
import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import type { FloorPlan } from "@/lib/types";
import { floorPieces, furniture, planBounds, wallPieces, type Box, type Heights } from "./model";
import { flooringFor, type FinishesLike } from "./flooring";
import { finishLook } from "./textures";
import { Objects3D } from "./objects3d";
import { AmbientOcclusion, SkyEnvironment, quickShaders } from "./realism";

export type CameraPreset = "top" | "bird";

export interface SceneProps {
  plan: FloorPlan;
  heights: Heights;
  finishes?: FinishesLike | null;
  preset: CameraPreset;
  cutaway: boolean;
  showFurniture: boolean;
  showLabels: boolean;
  dark: boolean;
  /** Changes whenever the user asks to re-frame the camera. */
  frameToken: number;
  /** Room labels are DOM elements outside the canvas; the scene positions them each frame. */
  labelEls?: React.RefObject<Map<string, HTMLElement>>;
  /** Extra space kept clear at the bottom of the view (e.g. for a legend), in px. */
  bottomInset?: number;
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

function useMaterials(dark: boolean) {
  return React.useMemo(() => {
    const plaster = new THREE.MeshStandardMaterial({ color: "#f5f2ec", roughness: 0.92 });
    const plasterExt = new THREE.MeshStandardMaterial({ color: "#efe9df", roughness: 0.95 });
    const poche = new THREE.MeshStandardMaterial({ color: dark ? "#3a3d44" : "#2f3237", roughness: 0.8 });
    const concrete = new THREE.MeshStandardMaterial({ color: "#cfcac2", roughness: 0.9 });
    const glass = new THREE.MeshPhysicalMaterial({ color: "#a9cfe0", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.38, clearcoat: 1 });
    const frame = new THREE.MeshStandardMaterial({ color: "#3d3f42", roughness: 0.5, metalness: 0.3 });
    const door = new THREE.MeshStandardMaterial({ color: "#9b7653", roughness: 0.6 });
    // Box faces: +x, -x, +y (top), -y, +z, -z
    const wallMats = [plaster, plaster, poche, plaster, plaster, plaster];
    const extMats = [plasterExt, plasterExt, poche, plasterExt, plasterExt, plasterExt];
    const colMats = [concrete, concrete, poche, concrete, concrete, concrete];
    return { wallMats, extMats, colMats, glass, frame, door };
  }, [dark]);
}

const furnitureMats = new Map<string, THREE.MeshStandardMaterial>();
function furnitureMat(color: string) {
  let m = furnitureMats.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.75 });
    furnitureMats.set(color, m);
  }
  return m;
}

function BoxMesh({ b, material }: { b: Box; material: THREE.Material | THREE.Material[] }) {
  // plan (x, y) → world (x, ·, -y); rotation about +Y by the plan angle.
  return (
    <mesh
      geometry={unitBox}
      material={material}
      position={[b.cx, (b.z0 + b.z1) / 2, -b.cy]}
      rotation={[0, b.angle, 0]}
      scale={[b.length, b.z1 - b.z0, b.depth]}
      castShadow={b.part !== "glass"}
      receiveShadow
    />
  );
}

function Floors({ plan, finishes, dark }: { plan: FloorPlan; finishes?: FinishesLike | null; dark: boolean }) {
  const meshes = React.useMemo(() => {
    return floorPieces(plan, (k) => flooringFor(k, finishes)).map((p) => {
      const geom = new THREE.ShapeGeometry(new THREE.Shape(p.room.polygon.map((q) => new THREE.Vector2(q.x, q.y))));
      let mat: THREE.MeshStandardMaterial;
      if (p.finish) {
        const look = finishLook(p.finish);
        look.map.repeat.set(1 / look.metres, 1 / look.metres);
        mat = new THREE.MeshStandardMaterial({ map: look.map, roughness: look.roughness, metalness: 0.02 });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: dark ? "#2a2c30" : "#8d8a85", roughness: 0.9 });
      }
      return { key: p.key, geom, mat };
    });
  }, [plan, finishes, dark]);
  // Free GPU buffers when the plan changes or the view closes (textures are shared and kept).
  React.useEffect(
    () => () =>
      meshes.forEach((m) => {
        m.geom.dispose();
        m.mat.dispose();
      }),
    [meshes],
  );
  return (
    <group>
      {meshes.map((m) => (
        <mesh key={m.key} geometry={m.geom} material={m.mat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} receiveShadow />
      ))}
    </group>
  );
}

/** Size of a label with and without its area line, measured once per text. */
function labelSize(el: HTMLElement, cache: Map<string, { w: number; h: number; sw: number; sh: number }>) {
  const text = el.textContent ?? "";
  let s = cache.get(text);
  if (!s) {
    const was = el.hasAttribute("data-small");
    el.removeAttribute("data-small");
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.setAttribute("data-small", "");
    s = { w, h, sw: el.offsetWidth, sh: el.offsetHeight };
    el.toggleAttribute("data-small", was);
    if (w > 0) cache.set(text, s);
  }
  return s;
}

/**
 * Moves the DOM room labels to their rooms' on-screen positions every frame.
 * Labels never cover each other: the area line shows only where the room has
 * space for it, and of two names that would still overlap the larger room's stays.
 */
function LabelProjector({ plan, els }: { plan: FloorPlan; els: React.RefObject<Map<string, HTMLElement>> }) {
  const pieces = React.useMemo(
    () =>
      floorPieces(plan, () => null)
        .map((p) => ({ key: p.key, side: Math.sqrt(p.area), v: new THREE.Vector3(p.centroid.x, 0.05, -p.centroid.y) }))
        .sort((a, b) => b.side - a.side),
    [plan],
  );
  const { camera, size } = useThree();
  const tmp = React.useMemo(() => new THREE.Vector3(), []);
  const right = React.useMemo(() => new THREE.Vector3(), []);
  const sizes = React.useRef(new Map<string, { w: number; h: number; sw: number; sh: number }>());
  useFrame(() => {
    const map = els.current;
    if (!map) return;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    const shown: { el: HTMLElement; x: number; y: number; w: number; h: number; full: { w: number; h: number }; room: number }[] = [];
    const clash = (x: number, y: number, w: number, h: number, self?: HTMLElement) =>
      shown.some((o) => o.el !== self && Math.abs(o.x - x) * 2 < o.w + w + 4 && Math.abs(o.y - y) * 2 < o.h + h + 4);
    for (const p of pieces) {
      const el = map.get(p.key);
      if (!el) continue;
      tmp.copy(p.v).project(camera);
      const x = ((tmp.x + 1) / 2) * size.width;
      const y = ((1 - tmp.y) / 2) * size.height;
      const inView = tmp.z < 1 && Math.abs(tmp.x) < 1.2 && Math.abs(tmp.y) < 1.2;
      const s = labelSize(el, sizes.current);
      const visible = inView && !clash(x, y, s.sw, s.sh);
      el.style.opacity = visible ? "1" : "0";
      el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
      if (!visible) continue;
      const room = Math.abs(tmp.copy(p.v).addScaledVector(right, p.side).project(camera).x * 0.5 * size.width + size.width / 2 - x);
      shown.push({ el, x, y, w: s.sw, h: s.sh, full: s, room });
    }
    for (const o of shown) {
      const fits = o.full.w <= o.room * 1.1 && !clash(o.x, o.y, o.full.w, o.full.h, o.el);
      if (fits) {
        o.w = o.full.w;
        o.h = o.full.h;
      }
      if (o.el.hasAttribute("data-small") === fits) o.el.toggleAttribute("data-small", !fits);
    }
  });
  return null;
}

function Rig({ plan, preset, frameToken, bottomInset = 0 }: { plan: FloorPlan; preset: CameraPreset; frameToken: number; bottomInset?: number }) {
  const ref = React.useRef<CameraControls>(null);
  const { size } = useThree();
  const b = React.useMemo(() => planBounds(plan), [plan]);
  const first = React.useRef(true);
  React.useEffect(() => {
    const c = ref.current;
    if (!c || size.width === 0) return;
    const animate = !first.current;
    first.current = false;
    // World box of the building: plan (x, y) → (x, ·, -y), up to roughly storey height.
    const box = new THREE.Box3(new THREE.Vector3(b.x0 - 0.4, 0, -b.y1 - 0.4), new THREE.Vector3(b.x1 + 0.4, 1.5, -b.y0 + 0.4));
    if (preset === "top") {
      // fitToBox snaps to the nearest axis view, which is exactly the top view here.
      // Padding in world units: metres per pixel once the building fills the space the margins leave.
      const w = Math.max(b.x1 - b.x0, 4);
      const h = Math.max(b.y1 - b.y0, 4);
      const scale = (inset: number) => Math.max(w / Math.max(120, size.width - 48), h / Math.max(120, size.height - 84 - inset));
      // The finishes list sits in the bottom-left corner: keep clear of it only when the plan is wide enough to reach it.
      const inset = (size.width - w / scale(0)) / 2 > 230 ? 0 : bottomInset;
      const perPx = scale(inset);
      c.rotateTo(0, 0, animate);
      void c.fitToBox(box, animate, {
        paddingTop: 60 * perPx,
        paddingLeft: 24 * perPx,
        paddingRight: 24 * perPx,
        paddingBottom: (24 + inset) * perPx,
      });
    } else {
      // Angled bird's-eye view from the front-right; fitToSphere keeps the angle.
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      sphere.radius *= 0.82;
      c.rotateTo(Math.PI / 7, Math.PI / 4.2, animate);
      void c.fitToSphere(sphere, animate);
    }
  }, [b, preset, frameToken, size.width, size.height, bottomInset]);
  return <CameraControls ref={ref} makeDefault minDistance={2} maxDistance={200} maxPolarAngle={Math.PI / 2.15} smoothTime={0.35} />;
}

function Lights({ plan }: { plan: FloorPlan }) {
  const b = planBounds(plan);
  const cx = (b.x0 + b.x1) / 2;
  const cz = -(b.y0 + b.y1) / 2;
  const span = Math.max(b.x1 - b.x0, b.y1 - b.y0, 4);
  const light = React.useRef<THREE.DirectionalLight>(null);
  React.useEffect(() => {
    light.current?.target.position.set(cx, 0, cz);
    light.current?.target.updateMatrixWorld();
  }, [cx, cz]);
  const s = span * 0.85;
  return (
    <>
      <hemisphereLight args={["#fffdf8", "#cfc6b8", 0.9]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        ref={light}
        position={[cx - span * 0.45, span * 1.6, cz + span * 0.35]}
        intensity={2.1}
        color="#fff6e8"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={6}
        shadow-camera-left={-s}
        shadow-camera-right={s}
        shadow-camera-top={s}
        shadow-camera-bottom={-s}
        shadow-camera-near={0.5}
        shadow-camera-far={span * 5}
      />
    </>
  );
}

function Building({ plan, heights, cutaway, showFurniture, dark }: Pick<SceneProps, "plan" | "heights" | "cutaway" | "showFurniture" | "dark">) {
  const m = useMaterials(dark);
  const cut = cutaway ? 1.25 : Infinity;
  const pieces = React.useMemo(() => wallPieces(plan, heights, cut), [plan, heights, cut]);
  // In cutaway, trim furniture at the cut too (wardrobes, wall cabinets).
  const items = React.useMemo(
    () => (showFurniture && !(plan.objects?.length) ? furniture(plan).filter((f) => f.z0 < cut - 0.01).map((f) => ({ ...f, z1: Math.min(f.z1, cut) })) : []),
    [plan, showFurniture, cut],
  );
  const b = planBounds(plan);
  const pad = 0.6;
  return (
    <group>
      {/* plinth */}
      <mesh position={[(b.x0 + b.x1) / 2, -0.075, -(b.y0 + b.y1) / 2]} receiveShadow>
        <boxGeometry args={[b.x1 - b.x0 + pad * 2, 0.15, b.y1 - b.y0 + pad * 2]} />
        <meshStandardMaterial color={dark ? "#3b3d42" : "#d9d4cb"} roughness={0.95} />
      </mesh>
      {pieces.map((p) => {
        const mat =
          p.part === "glass" ? m.glass : p.part === "frame" ? m.frame : p.part === "door" ? m.door : p.part === "column" ? m.colMats : p.wallKind === "external" ? m.extMats : m.wallMats;
        return <BoxMesh key={p.key} b={p} material={mat} />;
      })}
      {items.map((p) => (
        <BoxMesh key={p.key} b={p} material={furnitureMat(p.color ?? "#999999")} />
      ))}
      {showFurniture && (plan.objects?.length ?? 0) > 0 && <Objects3D objects={plan.objects ?? []} cut={cut} />}
    </group>
  );
}

export default function Plan3DScene(props: SceneProps) {
  const { plan, dark } = props;
  const b = planBounds(plan);
  const bg = dark ? "#18191c" : "#eef0f2";
  return (
    <Canvas
      shadows="percentage"
      onCreated={quickShaders}
      dpr={[1, 1.75]}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.92 }}
      camera={{ fov: 35, near: 0.1, far: 1000, position: [(b.x0 + b.x1) / 2, 30, -(b.y0 + b.y1) / 2 + 20] }}
      style={{ background: bg }}
    >
      <fog attach="fog" args={[bg, 60, 220]} />
      <SkyEnvironment sun={new THREE.Vector3(0.5, 0.8, 0.35)} warm={false} />
      <Lights plan={plan} />
      {/* ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[(b.x0 + b.x1) / 2, -0.151, -(b.y0 + b.y1) / 2]} receiveShadow>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color={dark ? "#222428" : "#e4e1da"} roughness={1} />
      </mesh>
      <Building {...props} />
      <Floors plan={plan} finishes={props.finishes} dark={dark} />
      {props.showLabels && props.labelEls && <LabelProjector plan={plan} els={props.labelEls} />}
      <Rig plan={plan} preset={props.preset} frameToken={props.frameToken} bottomInset={props.bottomInset} />
      <AmbientOcclusion enabled />
    </Canvas>
  );
}
