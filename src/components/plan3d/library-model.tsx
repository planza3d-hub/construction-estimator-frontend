"use client";
// Downloaded models (public/library/models), placed at a given size.
import * as React from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { libraryLoaded } from "./library";

type V3 = [number, number, number];

function Loaded({ name, position, turn = 0, height, hang, cast = true }: LibraryModelProps) {
  const { scene } = useGLTF(`/library/models/${name}/${name}.gltf`);
  const object = React.useMemo(() => {
    const o = scene.clone(true);
    const box = new THREE.Box3().setFromObject(o);
    const size = box.getSize(new THREE.Vector3());
    const k = height ? height / size.y : 1;
    const mid = box.getCenter(new THREE.Vector3());
    // stands on its base, or hangs from its top
    o.position.set(-mid.x * k, -(hang ? box.max.y : box.min.y) * k, -mid.z * k);
    o.scale.multiplyScalar(k);
    o.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      c.castShadow = cast;
      c.receiveShadow = true;
    });
    return o;
  }, [scene, height, hang, cast]);
  React.useEffect(() => libraryLoaded(), [object]);
  return (
    <group position={position} rotation={[0, turn, 0]}>
      <primitive object={object} />
    </group>
  );
}

interface LibraryModelProps {
  name: string;
  position: V3;
  turn?: number;
  height?: number;
  /** Hang from the top instead of standing on the base. */
  hang?: boolean;
  cast?: boolean;
}

/** Nothing is shown when the model cannot be loaded; the room stays usable. */
class Quiet extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function LibraryModel(props: LibraryModelProps) {
  return (
    <Quiet>
      <React.Suspense fallback={null}>
        <Loaded {...props} />
      </React.Suspense>
    </Quiet>
  );
}
