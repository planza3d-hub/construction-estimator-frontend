"use client";
import * as React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { Environment, Sky } from "@react-three/drei";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { SkyEnvironment } from "./realism";

// Kloofendal 48d Partly Cloudy (Pure Sky), Greg Zaal and Jarod Guest, CC0.
// https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky
const SKY = "/library/skies/kloofendal_48d_partly_cloudy_puresky_2k.hdr";

// A fixed, filtered noise tile for detail finer than the HDR panorama can
// resolve at the front camera's field of view. No frame-to-frame jitter.
function cloudNoise() {
  let seed = 7573;
  const noise = new Uint8Array(256 * 256);
  for (let i = 0; i < noise.length; i++) {
    seed = seed * 16807 % 2147483647;
    noise[i] = seed & 255;
  }
  const t = new THREE.DataTexture(noise, 256, 256, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = t.needsUpdate = true;
  return t;
}
const noise = cloudNoise();

const vertexShader = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    // Keep the sky centred on each eye, including the six reflection cameras.
    gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.)).xyww;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 direction;
  uniform sampler2D panorama;
  uniform sampler2D clouds;
  uniform vec3 sun;
  uniform float warmth;
  float density(vec2 uv) {
    float n = 0.;
    float a = 0.47;
    for (int i = 0; i < 7; i++) {
      n += a * texture2D(clouds, uv).r;
      uv = mat2(1.72, 1.19, -1.19, 1.72) * uv;
      a *= 0.54;
    }
    return n;
  }
  void main() {
    vec3 d = normalize(direction);
    // The sun in the source is at (1218,239) from the top left. Keep the
    // horizon level and place its bright patch behind the direct light.
    float azimuth = atan(d.z, d.x) - atan(sun.z, sun.x);
    float altitude = asin(clamp(d.y, 0., 1.));
    float noon = asin(clamp(sun.y, 0.08, 0.995));
    float v = altitude < noon ? 0.2661 * altitude / noon
      : 0.2661 + 0.2339 * (altitude - noon) / (1.5707963 - noon);
    vec3 sky = texture2D(panorama, vec2(0.595 + azimuth * 0.159155, 0.5 + v)).rgb;
    // The directional light supplies the solar disc. Limit its contribution
    // to reflections so it doesn't light surfaces twice.
    sky = min(sky * 1.65, vec3(8.0));
    // Thin, high clouds on a curved layer. The vanishing point is lined up
    // with the HDR horizon and the photographed sun supplies the glare.
    float h = max(0., d.y);
    vec2 uv = 0.013 * d.xz / (h + sqrt(h*h + 0.012));
    float n = density(uv + vec2(0.68, 0.52));
    float cover = smoothstep(0.49, 0.715, n + 0.055 * min(sky.r, 1.));
    float glare = max(0., dot(d, sun));
    vec3 blue = mix(vec3(0.62, 0.72, 0.85), vec3(0.095, 0.245, 0.59),
      1. - exp(-5.5 * h));
    vec3 cloud = mix(vec3(0.64, 0.69, 0.76), vec3(1.32, 1.31, 1.28), smoothstep(0.5, 0.8, n));
    vec3 atmosphere = mix(blue, cloud, cover) + 0.34 * pow(glare, 6.);
    sky = mix(atmosphere, sky, 0.09 + 0.91 * smoothstep(0.87, 0.986, glare));
    sky *= mix(vec3(1.), vec3(1.12, 0.79, 0.55), warmth * (1. - 0.6 * d.y));
    vec3 ground = vec3(0.22, 0.195, 0.155) * (1. - 0.35 * warmth);
    gl_FragColor = vec4(mix(ground, sky, smoothstep(-0.12, 0.015, d.y)), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** The same sky supplies the background, reflections, and the photo's cube map. */
export function Daylight({ sun, strength, hour, resolution = 512 }: { sun: THREE.Vector3; strength: number; hour: number; resolution?: number }) {
  const get = useThree((s) => s.get);
  const [map, setMap] = React.useState<THREE.DataTexture | null>(null);
  React.useEffect(() => {
    let active = true;
    const texture = new HDRLoader().load(SKY, (t) => {
      if (!active) return;
      t.wrapS = THREE.RepeatWrapping;
      setMap(t);
    }, undefined, () => { /* The procedural sky remains available offline. */ });
    return () => {
      active = false;
      texture.dispose();
    };
  }, []);

  React.useEffect(() => {
    const { scene } = get();
    scene.userData.hdrSky = !!map;
    scene.userData.relight = true;
    scene.userData.redraw = 4;
    return () => { scene.userData.hdrSky = false; };
  }, [get, map, hour]);

  const warmth = THREE.MathUtils.smoothstep(Math.abs(hour - 12), 3.4, 6);
  const uniforms = React.useMemo(() => ({
    panorama: { value: map }, clouds: { value: noise }, sun: { value: sun }, warmth: { value: warmth },
  }), [map, sun, warmth]);
  if (!map) return (
    <>
      <Sky distance={4500} sunPosition={sun} turbidity={6} rayleigh={1.2 + warmth * 1.3} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <SkyEnvironment sun={sun} warm={warmth > 0.5} strength={strength} resolution={resolution} />
    </>
  );

  const dome = (
    <mesh renderOrder={-10} scale={1400} frustumCulled={false}>
      <boxGeometry />
      <shaderMaterial uniforms={uniforms} vertexShader={vertexShader} fragmentShader={fragmentShader} side={THREE.BackSide} depthWrite={false} />
    </mesh>
  );
  return (
    <>
      {dome}
      <Environment resolution={resolution} frames={1} environmentIntensity={strength}>{dome}</Environment>
    </>
  );
}
