"use client";
// The building's frame in 3D (browser only). World: x right, y up, z = −plan y.
import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CameraControls, Line } from "@react-three/drei";
import { gridOf, heat } from "@/lib/structure/read";
import { beamBars, columnBars, flights, footingBars, footingBottom, ledgeBars, slabBars, stairBars, type Bar3, type V } from "@/lib/structure/rebar";
import type { Design, P, Pick, Stair } from "@/lib/structure/types";

export type Look = "use" | "steel" | "concrete";
export interface SceneProps {
  d: Design;
  look: Look;
  /** Only this floor, or all. */
  floor: number | null;
  /** Metres between the floors when pulled apart. */
  gap: number;
  slabs: boolean;
  sway: 0 | 1 | null;
  pick: Pick | null;
  onPick: (p: Pick | null) => void;
  onHover: (p: Pick | null) => void;
  /** Counts up to bring the whole building back into view. */
  frame: number;
  calm: boolean;
}

const unit = new THREE.BoxGeometry(1, 1, 1);
const unitEdges = new THREE.EdgesGeometry(unit);
const to3 = (v: V): [number, number, number] => [v[0], v[2], -v[1]];
const same = (a: Pick | null, b: Pick) => !!a && a.kind === b.kind && a.id === b.id && (a.kind !== "column" || a.floor === undefined || a.floor === b.floor);

interface Part {
  pick: Pick;
  used: number;
  ok: boolean;
  geometry: THREE.BufferGeometry;
  edges: THREE.BufferGeometry | null;
  position: [number, number, number];
  scale: [number, number, number];
  flat?: boolean;
}

function plate(poly: P[], top: number, thick: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(poly.map((p) => new THREE.Vector2(p[0], p[1]))), { depth: thick, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, top - thick, 0);
  return g;
}

/** Sloping waists, steps and the landing as one body. */
function stairBody(d: Design, s: Stair): THREE.BufferGeometry {
  const f = flights(d, s);
  const bits: THREE.BufferGeometry[] = [];
  const prism = (c: V[], thick: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    const p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const k = p.getX(i) > 0 ? (p.getZ(i) > 0 ? 2 : 3) : p.getZ(i) > 0 ? 1 : 0;
      const [x, y, z] = to3(c[k]);
      p.setXYZ(i, x, y - (p.getY(i) > 0 ? 0 : thick), z);
    }
    g.computeVertexNormals();
    bits.push(g);
  };
  const w = s.waist / 1000;
  const slope = Math.hypot(s.riser, s.tread) / s.tread;
  for (const c of f.steps) prism(c, w * slope);
  prism(f.landing, w);
  const n = s.risers / 2;
  for (const [a, b, e, g] of f.steps)
    for (let i = 0; i < n - 1; i++) {
      const mix = (p: V, q: V, t: number, z: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, z];
      const up = g[2] > a[2] ? 1 : -1;
      const lo = Math.min(a[2], g[2]);
      const k = up > 0 ? i : n - 2 - i;
      const z = lo + ((k + 1) * s.riser) / 1000;
      const [t0, t1] = [i / (n - 1), (i + 1) / (n - 1)];
      prism([mix(a, g, t0, z), mix(b, e, t0, z), mix(b, e, t1, z), mix(a, g, t1, z)], s.riser / 1000);
    }
  return mergeGeometries(bits.map((b) => b.toNonIndexed()));
}

/** What moves with the columns of a storey, and what moves with its floor. */
interface Level {
  index: number;
  y0: number;
  h: number;
  columns: Part[];
  plates: Part[];
}

function build(d: Design): Level[] {
  const box = (pick: Pick, used: number, ok: boolean, c: [number, number, number], s: [number, number, number]): Part => ({ pick, used, ok, geometry: unit, edges: unitEdges, position: c, scale: s });
  const body = (pick: Pick, used: number, ok: boolean, geometry: THREE.BufferGeometry, flat?: boolean): Part => ({ pick, used, ok, geometry, edges: new THREE.EdgesGeometry(geometry, 30), position: [0, 0, 0], scale: [1, 1, 1], flat });
  const lowest = Math.min(...d.columns.flatMap((c) => c.storeys.slice(0, 1).map((s) => s.from)));
  return d.floors.map((f) => {
    const y0 = f.index ? d.floors[f.index - 1].level : lowest;
    const columns = d.columns.flatMap((c) => c.storeys.filter((s) => s.floor === f.index).map((s) => box({ kind: "column", id: c.id, floor: f.index }, Math.max(s.used, d.joints.find((j) => j.column === c.id && j.floor === f.index)?.used ?? 0), c.ok, [c.at[0], (s.from + s.to) / 2, -c.at[1]], [c.bx / 1000, s.to - s.from, c.by / 1000])));
    if (f.index === 0)
      for (const q of d.footings) {
        const z = footingBottom(d, q);
        columns.push(box({ kind: "footing", id: q.id }, q.used, q.ok, [q.design.x + q.design.lx / 2, z + q.design.depth / 2000, -(q.design.y + q.design.ly / 2)], [q.design.lx, q.design.depth / 1000, q.design.ly]));
      }
    for (const s of d.stairs.filter((q) => q.storey === f.index)) {
      const used = Math.max(0, ...s.checks.filter((c) => !c.detail).map((c) => c.ratio));
      columns.push(body({ kind: "stair", id: `st${s.storey}` }, used, used <= 1.005, stairBody(d, s)));
    }
    const plates = d.beams.filter((b) => b.floor === f.index).map((b) => {
      const flat = Math.abs(b.b[0] - b.a[0]) > Math.abs(b.b[1] - b.a[1]);
      const [w, h] = [b.width / 1000, b.depth / 1000];
      // a hair lower than the slab, so the two tops do not flicker
      return box({ kind: "beam", id: b.id }, b.used, b.ok, [(b.a[0] + b.b[0]) / 2, f.level - h / 2 - 0.002, -(b.a[1] + b.b[1]) / 2], [flat ? b.length : w, h, flat ? w : b.length]);
    });
    for (const s of d.slabs) if (s.floor === f.index && s.design) plates.push(body({ kind: "slab", id: s.id }, s.used, s.ok, plate(s.polygon, f.level, s.design.thickness / 1000), true));
    for (const l of d.ledges) if (l.floor === f.index) plates.push(body({ kind: "ledge", id: l.id }, l.used, l.ok, plate(l.polygon, f.level, l.design.thickness / 1000), true));
    return { index: f.index, y0, h: f.level - y0, columns, plates };
  });
}

function segments(bars: Bar3[]): THREE.BufferGeometry {
  let n = 0;
  for (const b of bars) n += b.pts.length - 1;
  const a = new Float32Array(n * 6);
  let i = 0;
  for (const b of bars)
    for (let k = 1; k < b.pts.length; k++) {
      a.set(to3(b.pts[k - 1]), i);
      a.set(to3(b.pts[k]), i + 3);
      i += 6;
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(a, 3));
  return g;
}

function barsOf(d: Design, p: Pick): Bar3[] {
  switch (p.kind) {
    case "column": {
      const c = d.columns.find((x) => x.id === p.id);
      return c ? columnBars(d, c, p.floor ?? 0) : [];
    }
    case "beam": {
      const b = d.beams.find((x) => x.id === p.id);
      return b ? beamBars(d, b) : [];
    }
    case "slab": {
      const s = d.slabs.find((x) => x.id === p.id);
      return s ? slabBars(d, s) : [];
    }
    case "ledge": {
      const l = d.ledges.find((x) => x.id === p.id);
      return l ? ledgeBars(d, l) : [];
    }
    case "footing": {
      const f = d.footings.find((x) => x.id === p.id);
      return f ? footingBars(d, f) : [];
    }
    case "stair": {
      const s = d.stairs.find((x) => `st${x.storey}` === p.id);
      return s ? stairBars(d, s) : [];
    }
  }
}

export const MAIN = "#ff8a73";
export const TIE = "#6db0f2";
const PICKED = "#f7ce51";

const Member = React.memo(function Member({ part, look, state, onPick, onHover }: { part: Part; look: Look; state: "pick" | "hover" | "none"; onPick: SceneProps["onPick"]; onHover: SceneProps["onHover"] }) {
  const see = look === "steel";
  const colour = state === "pick" ? PICKED : look === "use" ? heat(part.used, part.ok) : part.ok ? "#b9bdb8" : heat(part.used, false);
  const opacity = see ? (state === "none" ? 0.05 : 0.22) : part.flat ? (state === "none" ? 0.42 : 0.8) : 1;
  return (
    <group position={part.position} scale={part.scale}>
      <mesh
        geometry={part.geometry}
        renderOrder={part.flat ? 2 : 1}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          onPick(part.pick);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(part.pick);
        }}
        onPointerOut={() => onHover(null)}
      >
        <meshStandardMaterial key={opacity < 1 ? "t" : "s"} color={colour} roughness={0.72} metalness={0.02} emissive={colour} emissiveIntensity={state === "pick" ? 0.35 : state === "hover" ? 0.4 : 0.1} transparent={opacity < 1} opacity={opacity} depthWrite={opacity >= 1} />
      </mesh>
      {part.edges && (
        <lineSegments geometry={part.edges} renderOrder={3}>
          <lineBasicMaterial color={state === "none" ? "#ffffff" : PICKED} transparent opacity={state === "none" ? (see ? 0.2 : 0.28) : 0.95} />
        </lineSegments>
      )}
    </group>
  );
});

const ease = (t: number) => 1 - (1 - Math.min(Math.max(t, 0), 1)) ** 3;

function Building({ d, look, floor, gap, slabs, sway, pick, hover, onPick, onHover, calm }: Omit<SceneProps, "frame"> & { hover: Pick | null }) {
  const levels = React.useMemo(() => build(d), [d]);
  React.useEffect(() => () => levels.forEach((l) => [...l.columns, ...l.plates].forEach((p) => p.geometry !== unit && (p.geometry.dispose(), p.edges?.dispose()))), [levels]);
  const steel = React.useMemo(() => {
    if (look !== "steel") return null;
    return levels.map((l) => {
      const of = (parts: Part[]) => parts.flatMap((p) => barsOf(d, p.pick));
      const [c, p] = [of(l.columns), of(l.plates)];
      return { cm: segments(c.filter((b) => !b.tie)), ct: segments(c.filter((b) => b.tie)), pm: segments(p.filter((b) => !b.tie)), pt: segments(p.filter((b) => b.tie)) };
    });
  }, [d, levels, look]);
  React.useEffect(() => () => steel?.forEach((s) => Object.values(s).forEach((g) => g.dispose())), [steel]);
  const mine = React.useMemo(() => {
    if (!pick || look !== "steel") return null;
    const p: Pick = pick.kind === "column" && pick.floor === undefined ? { ...pick, floor: 0 } : pick;
    const bars = barsOf(d, p);
    const pts = (tie: boolean) => bars.filter((b) => !!b.tie === tie).flatMap((b) => b.pts.slice(1).flatMap((q, i) => [to3(b.pts[i]), to3(q)]));
    return { floor: levels.find((l) => [...l.columns, ...l.plates].some((q) => same(p, q.pick)))?.index, low: p.kind === "column" || p.kind === "footing" || p.kind === "stair", main: pts(false), tie: pts(true) };
  }, [d, levels, look, pick]);

  // how far each floor moves sideways, largest shown as 0.45 m
  const moves = React.useMemo(() => {
    if (sway === null) return null;
    const sum: number[] = [];
    d.lateral.floors.forEach((f, i) => sum.push((sum[i - 1] ?? 0) + (sway ? f.drift_y : f.drift_x) * Math.max(levels[i]?.h ?? 3, 0.1)));
    const k = 0.45 / Math.max(...sum, 1e-6);
    return sum.map((s) => s * k);
  }, [d, levels, sway]);

  const cols = React.useRef<(THREE.Group | null)[]>([]);
  const tops = React.useRef<(THREE.Group | null)[]>([]);
  const now = React.useRef({ gap: calm ? gap : 0, grow: calm ? 99 : 0, beat: 0, amp: 0 });
  const invalidate = useThree((s) => s.invalidate);
  React.useEffect(() => invalidate(), [gap, sway, floor, invalidate, levels]);
  useFrame((_, dt) => {
    const n = now.current;
    const step = Math.min(dt, 0.05);
    n.gap = calm ? gap : THREE.MathUtils.damp(n.gap, gap, 7, step);
    n.grow = Math.min(n.grow + step, 99);
    n.amp = calm ? (moves ? 1 : 0) : THREE.MathUtils.damp(n.amp, moves ? 1 : 0, 5, step);
    if (moves) n.beat += step * 2.6;
    const beat = (calm ? 1 : Math.sin(n.beat)) * n.amp;
    levels.forEach((l, i) => {
      const at = (k: number) => (k < 0 || !moves ? 0 : (moves[k] ?? 0) * beat);
      const [lo, hi] = [at(i - 1), at(i)];
      const t = n.grow * 1.7 - i * Math.min(0.55, 4 / levels.length);
      const [rise, land] = [ease(t), ease(t - 0.5)];
      const y = i * n.gap;
      const c = cols.current[i];
      if (c) {
        // a lean along the push: the foot stays, the head moves with its floor
        const lean = (hi - lo) / Math.max(l.h, 0.1);
        const [lx, lz] = sway === 1 ? [0, -lean] : [lean, 0];
        const [ox, oz] = sway === 1 ? [0, -lo] : [lo, 0];
        c.matrix.set(1, lx, 0, ox - lx * l.y0, 0, rise, 0, y + l.y0 * (1 - rise), 0, lz, 1, oz - lz * l.y0, 0, 0, 0, 1);
        c.matrixWorldNeedsUpdate = true;
        c.visible = t > 0;
      }
      const p = tops.current[i];
      if (p) {
        p.position.set(sway === 1 ? 0 : hi, y + (1 - land) * 1.4, sway === 1 ? -hi : 0);
        p.visible = t > 0.5;
      }
    });
    const growing = n.grow * 1.7 < levels.length * Math.min(0.55, 4 / levels.length) + 2;
    if (growing || (moves && !calm) || Math.abs(n.gap - gap) > 0.002 || (!moves && n.amp > 0.002)) invalidate();
  });

  const state = (p: Pick) => (same(pick, p) ? "pick" : same(hover, p) ? "hover" : "none");
  const shown = (i: number) => floor === null || floor === i;
  const lines = (g: THREE.BufferGeometry, colour: string, o: number) => (
    <lineSegments geometry={g} renderOrder={4}>
      <lineBasicMaterial color={colour} transparent opacity={o} />
    </lineSegments>
  );
  const strong = mine && mine.floor !== undefined ? <>{mine.main.length > 0 && <Line points={mine.main} segments color={MAIN} lineWidth={3.2} renderOrder={6} />}{mine.tie.length > 0 && <Line points={mine.tie} segments color={TIE} lineWidth={2} renderOrder={6} />}</> : null;
  return (
    <>
      {levels.map((l, i) => (
        <React.Fragment key={l.index}>
          <group visible={shown(i)}>
            <group ref={(g) => { cols.current[i] = g; }} matrixAutoUpdate={false}>
              {shown(i) && l.columns.map((p) => <Member key={`${p.pick.kind}${p.pick.id}`} part={p} look={look} state={state(p.pick)} onPick={onPick} onHover={onHover} />)}
              {steel && shown(i) && <>{lines(steel[i].cm, MAIN, 0.75)}{lines(steel[i].ct, TIE, 0.4)}</>}
              {mine?.floor === i && mine.low && strong}
            </group>
            <group ref={(g) => { tops.current[i] = g; }}>
              {shown(i) && l.plates.filter((p) => slabs || !p.flat).map((p) => <Member key={p.pick.id} part={p} look={look} state={state(p.pick)} onPick={onPick} onHover={onHover} />)}
              {steel && shown(i) && slabs && <>{lines(steel[i].pm, MAIN, 0.55)}{lines(steel[i].pt, TIE, 0.4)}</>}
              {steel && shown(i) && !slabs && <BeamSteel d={d} floor={i} />}
              {mine?.floor === i && !mine.low && strong}
            </group>
          </group>
        </React.Fragment>
      ))}
    </>
  );
}

/** Steel of the beams alone, for when the slabs are switched off. */
function BeamSteel({ d, floor }: { d: Design; floor: number }) {
  const g = React.useMemo(() => {
    const b = d.beams.filter((x) => x.floor === floor).flatMap((x) => beamBars(d, x));
    return [segments(b.filter((x) => !x.tie)), segments(b.filter((x) => x.tie))] as const;
  }, [d, floor]);
  React.useEffect(() => () => g.forEach((x) => x.dispose()), [g]);
  return (
    <>
      <lineSegments geometry={g[0]} renderOrder={4}><lineBasicMaterial color={MAIN} transparent opacity={0.8} /></lineSegments>
      <lineSegments geometry={g[1]} renderOrder={4}><lineBasicMaterial color={TIE} transparent opacity={0.4} /></lineSegments>
    </>
  );
}

function Grid({ d, y }: { d: Design; y: number }) {
  const g = gridOf(d.columns);
  const f = d.footings.map((q) => q.design);
  const [x0, x1] = [Math.min(...f.map((q) => q.x)) - 0.7, Math.max(...f.map((q) => q.x + q.lx)) + 0.7];
  const [y0, y1] = [Math.min(...f.map((q) => q.y)) - 0.7, Math.max(...f.map((q) => q.y + q.ly)) + 0.7];
  return (
    <group>
      {g.xs.map((l) => (
        <React.Fragment key={l.name}>
          <Line points={[[l.at, y, -y0], [l.at, y, -y1]]} color="#ffffff" transparent opacity={0.22} lineWidth={1} dashed dashSize={0.35} gapSize={0.18} />
          <Tag at={[l.at, y, -y0 + 0.45]} text={l.name} />
        </React.Fragment>
      ))}
      {g.ys.map((l) => (
        <React.Fragment key={l.name}>
          <Line points={[[x0, y, -l.at], [x1, y, -l.at]]} color="#ffffff" transparent opacity={0.22} lineWidth={1} dashed dashSize={0.35} gapSize={0.18} />
          <Tag at={[x0 - 0.45, y, -l.at]} text={l.name} />
        </React.Fragment>
      ))}
    </group>
  );
}

/** Name of a grid line in a ring, the same size at every distance. */
function Tag({ at, text }: { at: V; text: string }) {
  const map = React.useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 96;
    const g = c.getContext("2d")!;
    g.fillStyle = "#14181c";
    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(48, 48, 44, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = "#fff";
    g.font = `600 ${text.length > 1 ? 40 : 48}px ${getComputedStyle(document.body).fontFamily}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 48, 51);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [text]);
  React.useEffect(() => () => map.dispose(), [map]);
  return <sprite position={at} scale={0.018} raycast={() => null}><spriteMaterial map={map} sizeAttenuation={false} toneMapped={false} /></sprite>;
}

function Camera({ d, gap, floor, frame, calm }: { d: Design; gap: number; floor: number | null; frame: number; calm: boolean }) {
  const c = React.useRef<CameraControls>(null);
  const size = useThree((s) => s.size);
  const first = React.useRef(true);
  const aspect = size.width / Math.max(size.height, 1);
  // a member that changes its size does not move the camera, another building does
  const shape = React.useMemo(() => {
    const f = d.footings.flatMap((q) => [q.design.x, q.design.x + q.design.lx]);
    const g = d.footings.flatMap((q) => [q.design.y, q.design.y + q.design.ly]);
    return [Math.min(...f), Math.max(...f), Math.min(...g), Math.max(...g), ...d.floors.map((q) => q.level)].map((v) => Math.round(v / 2)).join();
  }, [d]);
  React.useEffect(() => {
    const f = d.footings.map((q) => q.design);
    const [x0, x1] = [Math.min(...f.map((q) => q.x)), Math.max(...f.map((q) => q.x + q.lx))];
    const [y0, y1] = [Math.min(...f.map((q) => q.y)), Math.max(...f.map((q) => q.y + q.ly))];
    const low = Math.min(...d.footings.map((q) => footingBottom(d, q)));
    const top = d.floors[d.floors.length - 1].level;
    const [z0, z1] = floor === null ? [low, top + gap * (d.floors.length - 1)] : [(floor ? d.floors[floor - 1].level : low) + gap * floor, d.floors[floor].level + gap * floor];
    const r = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2;
    const far = (r / Math.sin((17.5 * Math.PI) / 180)) * 0.94 * Math.max(1, 1.15 / aspect);
    const at = new THREE.Vector3((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2);
    const from = new THREE.Vector3(0.72, floor === null ? 0.42 : 0.8, 0.86).normalize().multiplyScalar(far).add(at);
    void c.current?.setLookAt(from.x, from.y, from.z, at.x, at.y, at.z, !first.current && !calm);
    first.current = false;
    // the shape of the window decides the distance, small changes of it do not
  }, [shape, gap, floor, frame, calm, aspect > 1.15]); // eslint-disable-line react-hooks/exhaustive-deps
  return <CameraControls ref={c} makeDefault minDistance={1.2} maxDistance={220} dollySpeed={0.6} smoothTime={0.35} />;
}

export default function Scene(p: SceneProps) {
  const [hover, setHover] = React.useState<Pick | null>(null);
  const { onHover } = p;
  const over = React.useCallback((q: Pick | null) => {
    setHover(q);
    onHover(q);
  }, [onHover]);
  const base = React.useMemo(() => Math.min(...p.d.footings.map((q) => footingBottom(p.d, q))) - 0.08, [p.d]);
  return (
    <Canvas frameloop="demand" dpr={[1, 1.75]} camera={{ fov: 35, near: 0.1, far: 600, position: [20, 14, 20] }} gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }} onPointerMissed={() => p.onPick(null)} style={{ cursor: hover ? "pointer" : "grab" }}>
      <hemisphereLight args={["#ffffff", "#59636d", 1.5]} />
      <directionalLight position={[14, 26, 12]} intensity={1.9} />
      <directionalLight position={[-16, 8, -14]} intensity={0.55} />
      <Building {...p} hover={hover} onHover={over} />
      <Grid d={p.d} y={base} />
      <Camera d={p.d} gap={p.gap} floor={p.floor} frame={p.frame} calm={p.calm} />
    </Canvas>
  );
}
