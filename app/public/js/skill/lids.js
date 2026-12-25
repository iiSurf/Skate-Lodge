/* A blink: the eye and its lid come down to a line, and the closed eye in the shapes' file shows at the bottom of it.
   Gives what sets how closed they are, 0 to 1. */
export function lids(root) {
  const box = (m) => (m.geometry.computeBoundingBox(), m.geometry.boundingBox), white = box(root.children.find((m) => m.name === "ball.l"));
  const lid = { value: 0 }, lidAt = { value: white.min.y + 0.34 * (white.max.y - white.min.y) }, open = [], shut = root.children.filter((m) => /^shut\./.test(m.name));
  for (const mesh of root.children) {
    const over = /^(look-)?(lid|lash|liner)\./.test(mesh.name);
    if (!mesh.visible || (!over && !/^(ball|eye|iris|pupil|glow|glint2?)\./.test(mesh.name))) continue;
    const m = (mesh.material = mesh.material.clone());
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { lid, lidAt, lidOut: { value: over ? 0.016 : 0 } }); // the eye is round, so its lid comes forward on the way
      sh.vertexShader = `uniform float lid, lidAt, lidOut;\n${sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y = mix(transformed.y, lidAt, lid); transformed.z += lidOut * lid;")}`;
    };
    m.customProgramCacheKey = () => "blink";
    open.push(mesh);
  }
  return (v) => {
    lid.value = v;
    for (const m of open) m.visible = v < 0.7;
    for (const m of shut) m.visible = v >= 0.7;
  };
}
