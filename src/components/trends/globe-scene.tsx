"use client";
// A globe of dots (land outlines: Natural Earth, public domain) with a pin for
// every country. Drag to turn; it turns by itself until something is chosen.
import * as React from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { COUNTRIES } from "@/lib/trends/countries";
import type { CountryCode } from "@/lib/trends/types";
import LAND from "@/lib/trends/land.json";

const on = (lat: number, lon: number, r = 1) => {
  const [a, b] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  return new THREE.Vector3(Math.cos(a) * Math.sin(b) * r, Math.sin(a) * r, Math.cos(a) * Math.cos(b) * r);
};

const DOTS = (() => {
  const v = new Float32Array((LAND.length / 2) * 3);
  for (let i = 0; i < LAND.length / 2; i++) on(LAND[i * 2] / 10, LAND[i * 2 + 1] / 10, 1.002).toArray(v, i * 3);
  return v;
})();

const HALO = {
  vertexShader: "varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "varying vec3 n; uniform vec3 c; void main(){ float k = pow(0.72 - dot(n, vec3(0.0, 0.0, 1.0)), 4.0); gl_FragColor = vec4(c, clamp(k, 0.0, 1.0) * 0.8); }",
};

/** Dots that sit on the surface: round, and smaller towards the edge. */
const DOT = {
  vertexShader: "varying float f; uniform float s; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normalize(position)); f = n.z; gl_PointSize = s * (0.55 + 0.45 * max(n.z, 0.0)); gl_Position = projectionMatrix * p; }",
  fragmentShader: "varying float f; uniform vec3 c; void main(){ if (f < 0.02 || length(gl_PointCoord - 0.5) > 0.5) discard; gl_FragColor = vec4(c, 0.25 + 0.7 * smoothstep(0.0, 0.7, f)); }",
};

/** Line from one place to another, lifted off the ground in the middle. */
function arcOf(a: THREE.Vector3, b: THREE.Vector3) {
  const mid = a.clone().add(b).normalize().multiplyScalar(1 + a.distanceTo(b) * 0.32);
  return new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 48, 0.0045, 6);
}

function World({ picked, pick, heat, still }: { picked: CountryCode; pick: (c: CountryCode) => void; heat: Record<string, number>; still: boolean }) {
  const group = React.useRef<THREE.Group>(null);
  const pulse = React.useRef<THREE.Mesh>(null);
  const line = React.useRef<THREE.Mesh>(null);
  const { gl, size } = useThree();
  const home = COUNTRIES.find((c) => c.code === picked)!;
  const st = React.useRef({ x: 0.35, y: -1.2, drag: null as null | { x: number; y: number }, own: false, drawn: 0 });
  const arc = React.useMemo(() => {
    const to = COUNTRIES.find((c) => c.code === (picked === "IN" ? "IT" : "IN"))!;
    return arcOf(on(home.lat, home.lon, 1.004), on(to.lat, to.lon, 1.004));
  }, [home, picked]);
  React.useEffect(() => () => arc.dispose(), [arc]);
  React.useEffect(() => {
    const s = st.current;
    s.own = false;
    s.drawn = still ? 1 : 0;
  }, [picked, still]);
  React.useEffect(() => {
    const el = gl.domElement;
    const s = st.current;
    const down = (e: PointerEvent) => void (s.drag = { x: e.clientX, y: e.clientY });
    const move = (e: PointerEvent) => {
      if (!s.drag) return;
      const [dx, dy] = [e.clientX - s.drag.x, e.clientY - s.drag.y];
      if (Math.abs(dx) + Math.abs(dy) > 2) s.own = true;
      s.y += dx * 0.006;
      s.x = Math.max(-1, Math.min(1, s.x + dy * 0.006));
      s.drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => void (s.drag = null);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [gl]);
  useFrame(({ clock }, dt) => {
    const s = st.current;
    const g = group.current;
    if (!g) return;
    if (!s.own) {
      const [tx, ty] = [(home.lat * Math.PI) / 180 * 0.75, (-home.lon * Math.PI) / 180 + (still ? 0 : Math.sin(clock.elapsedTime * 0.25) * 0.16)];
      const k = still ? 1 : 1 - Math.exp(-dt * 2.6);
      // the short way round
      const turn = Math.atan2(Math.sin(ty - s.y), Math.cos(ty - s.y));
      s.y += turn * k;
      s.x += (tx - s.x) * k;
    }
    g.rotation.set(s.x, s.y, 0);
    const beat = still ? 0.4 : (clock.elapsedTime * 0.7) % 1;
    if (pulse.current) {
      pulse.current.scale.setScalar(1 + beat * 3.2);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - beat);
    }
    s.drawn = Math.min(1, s.drawn + dt * 0.75);
    if (line.current) line.current.geometry.setDrawRange(0, Math.floor((line.current.geometry.index?.count ?? 0) * s.drawn));
  });
  const dot = React.useMemo(() => ({ uniforms: { c: { value: new THREE.Color("#aeb9bf") }, s: { value: Math.min(size.width, size.height) * 0.0086 * gl.getPixelRatio() } }, ...DOT }), [size.width, size.height, gl]);
  const halo = React.useMemo(() => ({ uniforms: { c: { value: new THREE.Color("#f7ce51") } }, ...HALO }), []);
  const spot = on(home.lat, home.lon, 1.006);
  return (
    <>
      <mesh scale={1.16}>
        <sphereGeometry args={[1, 48, 48]} />
        <shaderMaterial {...halo} transparent side={THREE.BackSide} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
      <mesh>
        <sphereGeometry args={[0.995, 64, 64]} />
        <meshBasicMaterial color="#12181c" />
      </mesh>
      <group ref={group} rotation-order="XYZ">
        <points key={`${size.width}x${size.height}`}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[DOTS, 3]} />
          </bufferGeometry>
          <shaderMaterial {...dot} transparent depthWrite={false} />
        </points>
        {COUNTRIES.map((c) => {
          const mine = c.code === picked;
          const p = on(c.lat, c.lon, 1.01);
          return (
            <group key={c.code} position={p}>
              <mesh scale={(mine ? 1.5 : 0.8) * (0.8 + 0.5 * (heat[c.code] ?? 0.4))}>
                <sphereGeometry args={[0.022, 20, 20]} />
                <meshBasicMaterial color={mine ? "#ffffff" : "#f7ce51"} />
              </mesh>
              {/* easier to hit than the pin itself */}
              <mesh onClick={(e) => (e.stopPropagation(), pick(c.code))} onPointerOver={() => (gl.domElement.style.cursor = "pointer")} onPointerOut={() => (gl.domElement.style.cursor = "")}>
                <sphereGeometry args={[0.075, 8, 8]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
        <mesh ref={pulse} position={spot} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), spot.clone().normalize())}>
          <ringGeometry args={[0.03, 0.036, 40]} />
          <meshBasicMaterial color="#f7ce51" transparent side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh ref={line} geometry={arc}>
          <meshBasicMaterial color="#f7ce51" transparent opacity={0.85} />
        </mesh>
      </group>
    </>
  );
}

export default function GlobeScene({ active, ...p }: { picked: CountryCode; pick: (c: CountryCode) => void; heat: Record<string, number>; still: boolean; active: boolean }) {
  return (
    <Canvas flat dpr={[1, 2]} frameloop={active ? "always" : "never"} camera={{ fov: 32, position: [0, 0, 4.25] }} className="cursor-grab touch-pan-y active:cursor-grabbing" aria-label="Globe with the countries">
      <World {...p} />
    </Canvas>
  );
}
