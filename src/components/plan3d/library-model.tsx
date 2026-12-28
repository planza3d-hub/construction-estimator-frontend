"use client";
// Downloaded models (public/library/models), placed at a given size.
import * as React from "react";
import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { libraryLoaded } from "./library";

type V3 = [number, number, number];

/** The scanned pot in another colour: its light and dark places stay, the soil keeps its own colour. */
function painted(m: THREE.MeshStandardMaterial, color: string): THREE.MeshStandardMaterial {
  const out = m.clone();
  const want = { value: new THREE.Color(color) };
  out.onBeforeCompile = (s) => {
    s.uniforms.potColor = want;
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 potColor;")
      .replace(
        "#include <map_fragment>",
        // terracotta is strongly red, soil is not; 0.2 is how bright the scanned clay is on average
        "#include <map_fragment>\nfloat clay = smoothstep( 0.1, 0.24, diffuseColor.r - diffuseColor.b );\ndiffuseColor.rgb = mix( diffuseColor.rgb, potColor * clamp( dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.2, 0.0, 1.15 ), clay );",
      );
  };
  out.customProgramCacheKey = () => "painted-pot";
  out.userData.pot = color; // for the calculated photo
  return out;
}

function Loaded({ name, position, turn = 0, height, hang, cast = true, pot }: LibraryModelProps) {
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
      if (pot && c.material instanceof THREE.MeshStandardMaterial && c.material.name.endsWith("_pot")) c.material = painted(c.material, pot);
    });
    return o;
  }, [scene, height, hang, cast, pot]);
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
  /** Colour of a plant's pot; the scanned one when left out. */
  pot?: string;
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
