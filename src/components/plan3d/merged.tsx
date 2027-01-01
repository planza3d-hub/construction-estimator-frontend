"use client";
import * as React from "react";
import { mergeParts, type MergedMesh, type MeshPart } from "./merge";
import { Uprights } from "./upright";

/** Draws parts as one mesh per material. */
export function Merged({ parts }: { parts: MeshPart[] }) {
  const meshes = React.useMemo(() => mergeParts(parts), [parts]);
  React.useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);
  return <Meshes meshes={meshes} />;
}

interface Shared {
  meshes: MergedMesh[];
  users: number;
}

const shared = new Map<string, Shared>();

function take(name: string, make: () => MeshPart[]): Shared {
  let s = shared.get(name);
  if (!s) shared.set(name, (s = { meshes: mergeParts(make()), users: 0 }));
  return s;
}

/** Counts one more user; the returned function lets go and frees the shapes after the last one. */
function hold(name: string, s: Shared): () => void {
  s.users++;
  if (!shared.has(name)) shared.set(name, s);
  return () => {
    if (--s.users > 0) return;
    if (shared.get(name) === s) shared.delete(name);
    s.meshes.forEach((m) => m.geometry.dispose());
  };
}

/** Like `Merged`, but joined only once for everything with the same name: the storeys of a tower repeat. */
export function SharedMerged({ name, make }: { name: string; make: () => MeshPart[] }) {
  const s = React.useMemo(() => take(name, make), [name, make]);
  React.useEffect(() => hold(name, s), [name, s]);
  return <Meshes meshes={s.meshes} />;
}

function Meshes({ meshes }: { meshes: MergedMesh[] }) {
  const views = React.useContext(Uprights);
  return (
    <>
      {meshes.map((m) => (
        <mesh key={m.key} geometry={m.geometry} material={views?.material(m.material) ?? m.material} castShadow={m.cast} receiveShadow />
      ))}
    </>
  );
}
