"use client";
// The RCC frame in 3D, from the same structural model the BOQ prices:
// PCC beds and footings below ground, column stubs up to the plinth, plinth
// beams, then for every storey its columns and the beams under the slab.
import * as React from "react";
import * as THREE from "three";
import { Html } from "@react-three/drei";
import type { BeamSpan, StructuralModel } from "@/lib/types";
import type { Storey } from "@/lib/design/storeys";
import { sizedBox, surfaceMaterial } from "@/components/plan3d/realism";

/** Construction stages shown by the structure view. */
export const STAGES = ["Foundation", "Plinth", "Frame", "Walls", "Finished"] as const;
export type Stage = 0 | 1 | 2 | 3 | 4;

function useFrameMats() {
  const mats = React.useMemo(
    () => ({
      // fresh grey concrete for the frame, darker for what is cast in the ground
      frame: surfaceMaterial("concrete", { color: "#c9c5bd", roughness: 0.82 }, 0.4),
      footing: surfaceMaterial("concrete", { color: "#a9a49a", roughness: 0.9 }, 0.5),
      pcc: surfaceMaterial("concrete", { color: "#8f8a80", roughness: 0.95 }, 0.6),
      auto: surfaceMaterial("concrete", { color: "#b7b4d8", roughness: 0.8 }, 0.4),
      pit: new THREE.MeshStandardMaterial({ color: "#7a5f45", roughness: 1, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
    }),
    [],
  );
  React.useEffect(() => () => Object.values(mats).forEach((m) => m.dispose()), [mats]);
  return mats;
}

/** A real-size box (textured, true-scale UVs) centred at plan (x, y), from z0 to z1. */
function Block({ x, y, z0, z1, lx, ly, angle = 0, material }: { x: number; y: number; z0: number; z1: number; lx: number; ly: number; angle?: number; material: THREE.MeshStandardMaterial }) {
  const h = z1 - z0;
  if (h <= 0 || lx <= 0 || ly <= 0) return null;
  const metres = (material.userData as { metres?: number }).metres ?? 2;
  return <mesh geometry={sizedBox(lx, h, ly, metres)} material={material} position={[x, (z0 + z1) / 2, -y]} rotation={[0, angle, 0]} castShadow receiveShadow />;
}

function Beam({ b, z0, z1, width, material }: { b: BeamSpan; z0: number; z1: number; width: number; material: THREE.MeshStandardMaterial }) {
  const dx = b.b.x - b.a.x;
  const dy = b.b.y - b.a.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return null;
  return <Block x={(b.a.x + b.b.x) / 2} y={(b.a.y + b.b.y) / 2} z0={z0} z1={z1} lx={len} ly={width} angle={Math.atan2(dy, dx)} material={material} />;
}

export function StructureFrame({ model, storeys, stage, labels }: { model: StructuralModel; storeys: Storey[]; stage: Stage; labels: boolean }) {
  const mats = useFrameMats();
  const plinth = storeys[0]?.z ?? model.plinth_height;
  const lowest = model.floors[0];
  const gl = -0.03; // ground level of the scene
  const fdBottom = gl - model.foundation_depth;
  const colOf = React.useMemo(() => new Map(lowest?.columns.map((c) => [c.id, c]) ?? []), [lowest]);

  return (
    <group>
      {/* ---- foundation: PCC bed, footing, stub from footing top to plinth */}
      {model.footings.map((f) => {
        const c = colOf.get(f.column_id);
        const pccTop = fdBottom + model.pcc_thickness;
        const fTop = pccTop + f.depth;
        return (
          <group key={f.column_id}>
            {stage === 0 && (
              <Block x={f.center.x} y={f.center.y} z0={fdBottom - 0.02} z1={gl} lx={f.length + 2 * model.pcc_offset + 0.6} ly={f.breadth + 2 * model.pcc_offset + 0.6} material={mats.pit} />
            )}
            <Block x={f.center.x} y={f.center.y} z0={fdBottom} z1={pccTop} lx={f.length + 2 * model.pcc_offset} ly={f.breadth + 2 * model.pcc_offset} material={mats.pcc} />
            <Block x={f.center.x} y={f.center.y} z0={pccTop} z1={fTop} lx={f.length} ly={f.breadth} material={mats.footing} />
            {c && <Block x={c.center.x} y={c.center.y} z0={fTop} z1={plinth} lx={c.width} ly={c.depth} material={c.auto ? mats.auto : mats.frame} />}
            {labels && stage <= 1 && (
              <Html position={[f.center.x, gl + 0.25, -f.center.y]} center distanceFactor={14} zIndexRange={[20, 0]}>
                <div className="pointer-events-none select-none whitespace-nowrap rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[11px] font-semibold text-white shadow">
                  {f.mark} · {f.length.toFixed(2)}×{f.breadth.toFixed(2)}
                </div>
              </Html>
            )}
          </group>
        );
      })}
      {/* raft: one mat under the footprint */}
      {model.footings.length === 0 && /raft|mat/.test(model.foundation) && lowest && lowest.columns.length > 0 && (
        <RaftSlab model={model} material={mats.footing} top={fdBottom + model.pcc_thickness + model.raft_thickness} bottom={fdBottom + model.pcc_thickness} />
      )}

      {/* ---- plinth beams */}
      {stage >= 1 &&
        model.plinth_beams.map((b, i) => <Beam key={`pb-${i}`} b={b} z0={plinth - model.plinth_beam_depth} z1={plinth} width={model.plinth_beam_width} material={mats.frame} />)}

      {/* ---- columns and floor beams, storey by storey */}
      {stage >= 2 &&
        storeys.map((s) => {
          const fl = model.floors.find((f) => f.plan_id === s.plan.id);
          if (!fl) return null;
          const soffit = s.z + s.ftf - model.slab_thickness;
          return (
            <group key={s.key}>
              {fl.columns.map((c) => (
                <Block key={c.id} x={c.center.x} y={c.center.y} z0={s.z} z1={s.z + s.ftf} lx={c.width} ly={c.depth} material={c.auto ? mats.auto : mats.frame} />
              ))}
              {fl.beams.map((b, i) => (
                <Beam key={i} b={b} z0={s.z + s.ftf - model.beam_depth} z1={soffit + 0.002} width={model.beam_width} material={mats.frame} />
              ))}
            </group>
          );
        })}
    </group>
  );
}

function RaftSlab({ model, material, top, bottom }: { model: StructuralModel; material: THREE.MeshStandardMaterial; top: number; bottom: number }) {
  const pts = model.floors[0].columns.map((c) => c.center);
  const x0 = Math.min(...pts.map((p) => p.x)) - 0.6;
  const x1 = Math.max(...pts.map((p) => p.x)) + 0.6;
  const y0 = Math.min(...pts.map((p) => p.y)) - 0.6;
  const y1 = Math.max(...pts.map((p) => p.y)) + 0.6;
  return <Block x={(x0 + x1) / 2} y={(y0 + y1) / 2} z0={bottom} z1={top} lx={x1 - x0} ly={y1 - y0} material={material} />;
}
