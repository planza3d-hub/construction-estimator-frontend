import { createContext } from "react";
import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import type { reflectionFace } from "./merge";
import { pointInPolygon } from "@/lib/geometry";
import type { FloorPlan } from "@/lib/types";

/** One extra view shared by coplanar glass panels. The room probe still
 * supplies surfaces that are farther away or turned away from the camera. */
export class UprightViews {
  constructor(private readonly plan?: FloorPlan) {}
  private readonly mirror = new Reflector(new THREE.BufferGeometry(), { multisample: 0 });
  private readonly group = new THREE.Group();
  private readonly materials = new Map<THREE.Material, THREE.MeshStandardMaterial>();
  // One local, filtered cube for the parked vehicles. Paint and windshields
  // pick up the wall, trees and gate even when they fall outside the view.
  private drive: THREE.CubeCamera | null = null;
  private captureDrive = false;
  private readonly projection = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly uniforms = {
    uprightImage: { value: null as THREE.Texture | null },
    uprightPlane: { value: new THREE.Vector4() },
    uprightProjection: { value: new THREE.Matrix4() },
    uprightEye: { value: new THREE.Vector3() },
  };

  material(source: THREE.Material) {
    if (!this.plan && source.userData.vehicle && source instanceof THREE.MeshStandardMaterial) {
      const cached = this.materials.get(source);
      if (cached) return cached;
      this.drive ??= new THREE.CubeCamera(1.2, 400, new THREE.WebGLCubeRenderTarget(256, {
        type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
      }));
      this.captureDrive = true;
      const vehicle = source.clone();
      vehicle.envMap = this.drive.renderTarget.texture;
      vehicle.envMapIntensity = source.userData.vehicle === "glass" ? 2.2 : 1.45;
      this.materials.set(source, vehicle);
      return vehicle;
    }
    const kind = source.userData.reflecting;
    if (!kind || (kind === "glass") === !!this.plan || !(source instanceof THREE.MeshStandardMaterial)) return source;
    const cached = this.materials.get(source);
    if (cached) return cached;
    const m = source.clone();
    this.materials.set(source, m);
    m.customProgramCacheKey = () => "upright-" + kind;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = "varying vec3 mirrorPoint;\n" + shader.vertexShader.replace(
        "#include <begin_vertex>", "$&\n mirrorPoint = (modelMatrix * vec4(transformed, 1.)).xyz;");
      shader.fragmentShader = `
        varying vec3 mirrorPoint;
        uniform vec4 uprightPlane;
        uniform mat4 uprightProjection;
        uniform vec3 uprightEye;
        uniform sampler2D uprightImage;
      ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
        float planeDistance = abs(dot(uprightPlane, vec4(mirrorPoint, 1.0)));
        if (planeDistance < 0.035 && distance(cameraPosition, uprightEye) < 0.001) {
          vec4 p = uprightProjection * vec4(mirrorPoint, 1.0);
          vec2 uv = (p.xy / max(p.w, 0.001)) * 0.5 + 0.5;
          vec2 edge = min(uv, 1.0 - uv);
          float facing = abs(dot(normalize(cameraPosition - mirrorPoint), uprightPlane.xyz));
          float weight = ${kind === "mirror" ? "0.91" : kind === "screen" ? "0.083" : "0.36"} +
            0.48 * pow(1.0 - facing, 4.0);
          weight *= smoothstep(0., 0.03, min(edge.x, edge.y));
          outgoingLight = mix(outgoingLight, texture2D(uprightImage, uv).rgb, min(1., weight));
        }
        #include <opaque_fragment>
      `);
    };
    return m;
  }

  private driveView(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (!this.drive) return;
    // Let the main pass populate shadows with the cars present.
    if (gl.shadowMap.needsUpdate) {
      this.captureDrive = true;
      scene.userData.redraw = Math.max(scene.userData.redraw ?? 0, 2);
      return;
    }
    if (!this.captureDrive) return;
    const hidden: THREE.Mesh[] = [];
    const bounds = new THREE.Box3();
    scene.traverseVisible(obj => {
      if (obj instanceof THREE.Mesh && obj.material.userData?.vehicle) {
        bounds.expandByObject(obj);
        hidden.push(obj);
        obj.visible = false;
      }
    });
    if (!hidden.length) return;
    try {
      bounds.getCenter(this.drive.position);
      this.drive.position.y = bounds.max.y - 0.08;
      this.drive.update(gl, scene);
      this.captureDrive = false;
    } finally {
      for (const obj of hidden) obj.visible = true;
    }
  }

  draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, moving: boolean) {
    if (scene.userData.takingPhoto) return;
    const u = this.uniforms, mirror = this.mirror;
    u.uprightPlane.value.set(0, 0, 0, 1);
    u.uprightImage.value = null;
    scene.updateMatrixWorld();
    this.driveView(gl, scene);
    this.frustum.setFromProjectionMatrix(this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const surface = new THREE.Sphere();
    const center = surface.center, normal = new THREE.Vector3(), toEye = new THREE.Vector3();
    const best = new THREE.Plane();
    const room = this.plan?.rooms.find((r) => pointInPolygon({ x: camera.position.x, y: -camera.position.z }, r.polygon));
    let score = 0;
    scene.traverseVisible((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
      const kind = mesh.material.userData.reflecting;
      if (!kind || (kind === "glass") === !!this.plan) return;
      if (kind === "glass") mesh.material.emissiveIntensity = (scene.userData.night ?? 0) * 0.68;
      const faces: ReturnType<typeof reflectionFace>[] = mesh.geometry.userData.planes ?? [];
      for (const face of faces) {
        center.copy(face.center).applyMatrix4(mesh.matrixWorld);
        surface.radius = face.radius;
        if (!this.frustum.intersectsSphere(surface)) continue;
        if (this.plan && Math.abs(center.y - camera.position.y) > 1.7) continue;
        if (room && !pointInPolygon({ x: center.x, y: -center.z }, room.polygon)) continue;
        normal.copy(face.normal).transformDirection(mesh.matrixWorld);
        toEye.subVectors(camera.position, center);
        const d2 = toEye.lengthSq();
        if (d2 < 0.04 || (kind !== "glass" && d2 > 64)) continue;
        if (kind === "glass" && normal.dot(toEye) < 0) normal.negate();
        const rank = normal.dot(toEye.normalize()) * face.area / d2 * (kind === "mirror" ? 4 : 1);
        if (rank <= score) continue;
        score = rank;
        best.setFromNormalAndCoplanarPoint(normal, center.addScaledVector(normal, face.depth));
      }
    });
    if (!score) return;
    const target = mirror.getRenderTarget();
    const longSide = moving ? 480 : 896;
    const scale = Math.min(1, longSide / Math.max(1, gl.domElement.width, gl.domElement.height));
    target.setSize(Math.max(1, Math.round(gl.domElement.width * scale)), Math.max(1, Math.round(gl.domElement.height * scale)));
    // Clip just in front of the glass so the reflecting surface cannot feed
    // back into its own image. Only the main eye samples this texture.
    best.coplanarPoint(mirror.position).addScaledVector(best.normal, 0.009);
    mirror.quaternion.setFromUnitVectors(normal.set(0, 0, 1), best.normal);
    mirror.updateMatrixWorld();
    const current = gl.getRenderTarget(), auto = gl.shadowMap.autoUpdate, xr = gl.xr.enabled;
    try {
      mirror.onBeforeRender(gl, scene, camera, mirror.geometry, mirror.material as THREE.Material, this.group);
      const view = mirror.getReflectionCamera(camera);
      u.uprightProjection.value.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse);
      u.uprightPlane.value.set(...best.normal.toArray(), best.constant);
      u.uprightEye.value.copy(camera.position);
      u.uprightImage.value = target.texture;
    } finally {
      gl.xr.enabled = xr;
      gl.shadowMap.autoUpdate = auto;
      gl.setRenderTarget(current);
    }
  }

  dispose() {
    this.drive?.renderTarget.dispose();
    this.mirror.geometry.dispose();
    this.mirror.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.materials.clear();
  }
}

export const Uprights = createContext<UprightViews | null>(null);
