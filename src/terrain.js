import * as THREE from "three";

// Relevo topográfico: um plano deslocado por ruído, desenhado só com curvas de nível.
// Uma a cada cinco curvas é mais forte, como as curvas mestras de uma carta topográfica.

const noise = /* glsl */ `
vec3 permute(vec3 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
  m = m*m; m = m*m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
  vec3 g;
  g.x  = a0.x  * x0.x  + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
float fbm(vec2 p){
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++){ v += a * snoise(p); p *= 2.03; a *= 0.5; }
  return v;
}
`;

const vertexShader = /* glsl */ `
uniform float uTime;
uniform vec2 uMouse;
uniform float uMouseStrength;
varying float vHeight;
varying float vDepth;
varying vec2 vPos;
${noise}
void main(){
  vec3 p = position;
  vec2 q = p.xy * 0.22 + vec2(uTime * 0.012, uTime * 0.02);
  float h = fbm(q) * 1.35 + snoise(q * 0.35) * 0.9;
  // serra subindo para o fundo
  h += smoothstep(-1.0, 7.0, p.y) * 0.9;
  // o cursor ergue um pequeno morro
  float d = distance(p.xy, uMouse);
  h += exp(-d * d * 0.9) * 0.85 * uMouseStrength;
  p.z = h;
  vHeight = h;
  vPos = p.xy;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const fragmentShader = /* glsl */ `
uniform vec3 uLine;
uniform vec3 uGold;
uniform float uReveal;
uniform float uBands;
varying float vHeight;
varying float vDepth;
varying vec2 vPos;

float contour(float v, float width){
  float f = fract(v);
  float d = min(f, 1.0 - f);
  float w = fwidth(v) * width;
  return 1.0 - smoothstep(0.0, w, d);
}

void main(){
  float h = vHeight * uBands;
  float minor = contour(h, 1.0);
  float major = contour(h / 5.0, 1.6);

  // revela de perto para longe na abertura
  float reveal = smoothstep(uReveal * 18.0 - 2.0, uReveal * 18.0, vDepth);
  reveal = 1.0 - reveal;

  float fog = 1.0 - smoothstep(7.0, 22.0, vDepth);
  float heightTint = smoothstep(-0.6, 1.6, vHeight);

  vec3 col = mix(uLine, uGold, heightTint * 0.85);
  col = mix(col, uGold, major);
  float alpha = max(minor * 0.7, major) * fog * reveal;
  if (alpha < 0.01) discard;
  gl_FragColor = vec4(col, alpha);
}
`;

export function createTerrain(canvas, { reducedMotion = false } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    canvas.remove();
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60);
  camera.position.set(0, 3.1, 6.2);
  const target = new THREE.Vector3(0, 0.2, -2.5);
  camera.lookAt(target);

  const uniforms = {
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2(99, 99) },
    uMouseStrength: { value: 0 },
    uLine: { value: new THREE.Color("#5d6e8f") },
    uGold: { value: new THREE.Color("#e3b341") },
    uReveal: { value: reducedMotion ? 1 : 0 },
    uBands: { value: 5.2 },
  };

  const geometry = new THREE.PlaneGeometry(26, 22, 320, 280);
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.z = -4;
  scene.add(mesh);

  // plano invisível para achar o ponto sob o cursor
  const hitPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const mouseTarget = new THREE.Vector2(99, 99);
  let strengthTarget = 0;

  function onPointer(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    if (raycaster.ray.intersectPlane(hitPlane, hit)) {
      const local = mesh.worldToLocal(hit.clone());
      mouseTarget.set(local.x, local.y);
      strengthTarget = 1;
    }
  }
  function onLeave() { strengthTarget = 0; }
  if (!reducedMotion) {
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.addEventListener("pointerleave", onLeave);
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // em telas estreitas, recua a câmera para caber a serra
    camera.position.z = w / h < 0.8 ? 8.4 : 6.2;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
  }
  resize();
  window.addEventListener("resize", resize);

  let running = false;
  let raf = 0;
  const clock = new THREE.Clock();
  let scrollTilt = 0;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;
    uniforms.uMouse.value.lerp(mouseTarget, 0.06);
    uniforms.uMouseStrength.value += (strengthTarget - uniforms.uMouseStrength.value) * 0.05;
    camera.position.y = 3.1 + scrollTilt * 1.6;
    camera.lookAt(target.x, target.y - scrollTilt * 1.2, target.z);
    renderer.render(scene, camera);
    if (running) raf = requestAnimationFrame(frame);
  }

  return {
    uniforms,
    renderOnce() { renderer.render(scene, camera); },
    start() {
      if (running || reducedMotion) { if (reducedMotion) renderer.render(scene, camera); return; }
      running = true;
      clock.getDelta();
      raf = requestAnimationFrame(frame);
    },
    stop() { running = false; cancelAnimationFrame(raf); },
    setScroll(p) {
      scrollTilt = p;
      if (reducedMotion) {
        camera.position.y = 3.1 + p * 1.6;
        camera.lookAt(target.x, target.y - p * 1.2, target.z);
        renderer.render(scene, camera);
      }
    },
  };
}
