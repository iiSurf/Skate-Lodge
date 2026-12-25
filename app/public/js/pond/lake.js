/* What stands on the pond's ice shares this: the pond's light (design/new-look/pond3d.js), a soft shadow, and the sheet that fades a
   reflection. For pond/figures.js and challenge/show.js. */
import * as THREE from "/vendor/three-0.160.0/three.module.min.js";
export const LIGHT = [["#ffeedd", 1.05, [5, 7, 10]], ["#6fa8ff", 1.5, [-9, 7, -7]], ["#a26bff", 1.4, [10, 5, -8]]];

/* A soft round shadow, so a skater stands on the ice and not in front of it. */
export function shadow() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"), f = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  f.addColorStop(0, "rgba(27,53,90,0.42)");
  f.addColorStop(1, "rgba(27,53,90,0)");
  g.fillStyle = f;
  g.fillRect(0, 0, 64, 64);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  return m;
}

/* What fades the reflection: a sheet over it that keeps less and less of it the further down it is. Drawn between the two, for
   someone who stands at z. */
export function lakeVeil() {
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { top: { value: 0 }, low: { value: -1 } }, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
    vertexShader: "varying float y; void main() { y = position.y; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "varying float y; uniform float top; uniform float low; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 0.42 * smoothstep(low, top, y)); }",
  })), over = new THREE.Scene(), v = new THREE.Vector3();
  veil.frustumCulled = false;
  over.add(veil);
  return (r, camera, z) => {
    veil.material.uniforms.top.value = v.set(0, 0.02, z).project(camera).y;
    veil.material.uniforms.low.value = v.set(0, -0.72, z).project(camera).y;
    r.render(over, camera);
  };
}
