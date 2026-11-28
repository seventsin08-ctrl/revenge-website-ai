import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

/* ------------------------------------------------------------------
 * Config
 * ------------------------------------------------------------------ */

// The return date. Month is 0-based: 9 = October → 10 / 02 / 2028.
const RETURN_DATE = new Date(2028, 9, 2, 0, 0, 0);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/*
 * One keyframe per <section>. Scrolling blends between them.
 *  head:  position [x,y,z], rotation [rx, ry]
 *  ring:  position [x,y,z], scale, tilt [rx, ry], alpha, arc (0-1 of the circle drawn)
 *  key:   key-light strength (0-1), cam: camera z
 */
const KEYS = [
  // I.   I did many mistakes — bust centred, halo behind
  { head: [0.15, -1.15, 0], rot: [0.04, 0.42], ring: [0.55, 0.55, -1.3], rs: 1.15, tilt: [0, 0], ra: 1, arc: 1, key: 1, cam: 10 },
  // II.  Many, in fact — profile on the right, no halo
  { head: [2.4, -0.95, 0.2], rot: [0.22, -1.05], ring: [4.6, 1.8, -2.5], rs: 1.2, tilt: [0.2, -0.5], ra: 0, arc: 0.35, key: 0.85, cam: 10 },
  // III. Shields & swords — close-up, halo cutting the top right
  { head: [1.9, -1.55, 2.2], rot: [0.0, -0.32], ring: [2.6, 1.55, -0.6], rs: 1.35, tilt: [0, 0], ra: 1, arc: 0.78, key: 1, cam: 10 },
  // IV.  I will beat you all — three-quarter, halo tilted in 3D
  { head: [2.2, -0.95, 0.5], rot: [-0.08, -0.62], ring: [2.0, 0.35, -1.4], rs: 1.3, tilt: [0.35, -0.55], ra: 1, arc: 1, key: 1, cam: 10 },
  // V.   Ego & obsession — bust left, looking right
  { head: [-2.2, -1.05, 0.5], rot: [0.12, 0.85], ring: [-1.7, 0.55, -1.6], rs: 1.15, tilt: [-0.25, 0.6], ra: 1, arc: 1, key: 0.9, cam: 10 },
  // VI.  10/02/2028 — small, far, giant halo
  { head: [0, -1.3, -3.5], rot: [0.0, 0.0], ring: [0, 0.1, -4.2], rs: 2.6, tilt: [0, 0], ra: 1, arc: 1, key: 0.45, cam: 10 },
  // VII. What I have become — facing you, fully lit
  { head: [0, -1.0, 1.0], rot: [-0.06, 0.0], ring: [0, 0.55, -1.1], rs: 1.25, tilt: [0, 0], ra: 1, arc: 1, key: 1.15, cam: 10 },
];

/* ------------------------------------------------------------------
 * Shared: sections, scroll progress, loader
 * ------------------------------------------------------------------ */

const sections = [...document.querySelectorAll(".scene")];
const pctEl = document.getElementById("loader-pct");
const loaderEl = document.getElementById("loader");
let introStart = null;
let loaded = false;

function scrollProgress() {
  const y = window.scrollY + window.innerHeight * 0.5;
  for (let i = 0; i < sections.length; i++) {
    const top = sections[i].offsetTop;
    const h = sections[i].offsetHeight;
    if (y < top + h || i === sections.length - 1) {
      // centre of section i maps to keyframe i
      const centre = top + h * 0.5;
      if (y < centre) {
        if (i === 0) return 0;
        const prevCentre = sections[i - 1].offsetTop + sections[i - 1].offsetHeight * 0.5;
        return i - 1 + (y - prevCentre) / (centre - prevCentre);
      }
      if (i === sections.length - 1) return i;
      const nextCentre = sections[i + 1].offsetTop + sections[i + 1].offsetHeight * 0.5;
      return i + (y - centre) / (nextCentre - centre);
    }
  }
  return 0;
}

function finishLoading() {
  if (loaded) return;
  loaded = true;
  window.__x01Ready = true;
  loaderEl.classList.add("is-done");
  document.body.classList.remove("is-loading");
  revealVisible();
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

document.body.classList.add("is-loading");

/* ------------------------------------------------------------------
 * 3D scene
 * ------------------------------------------------------------------ */

function initScene() {
/* ------------------------------------------------------------------
 * Renderer / scene
 * ------------------------------------------------------------------ */

const canvas = document.getElementById("stage");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050506);
scene.fog = new THREE.Fog(0x050506, 9, 22);

const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 0, 10);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

/* Lights — hard, theatrical museum lighting */
const keyLight = new THREE.SpotLight(0xfff1e0, 260, 30, Math.PI / 7, 0.6, 1.6);
keyLight.position.set(-5, 6, 7);
scene.add(keyLight, keyLight.target);

const rimLight = new THREE.DirectionalLight(0xdfe6ff, 2.2);
rimLight.position.set(5, 3, -6);
scene.add(rimLight);

const blueLight = new THREE.PointLight(0x2c4bff, 18, 14, 2);
blueLight.position.set(-3, -5, 1);
scene.add(blueLight);

const ringLight = new THREE.PointLight(0xffffff, 40, 7, 2);
scene.add(ringLight);

/* ------------------------------------------------------------------
 * The halo ring — a torus whose arc can be "drawn" via a shader
 * ------------------------------------------------------------------ */

const ringGroup = new THREE.Group();
scene.add(ringGroup);

const ringMat = new THREE.ShaderMaterial({
  uniforms: {
    uArc: { value: 0 },
    uAlpha: { value: 1 },
    uColor: { value: new THREE.Color(2.6, 2.6, 2.6) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vN;
    varying vec3 vView;
    void main() {
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vView = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uArc;
    uniform float uAlpha;
    uniform vec3 uColor;
    varying vec2 vUv;
    varying vec3 vN;
    varying vec3 vView;
    void main() {
      // start drawing from the top of the circle, going clockwise
      float u = fract(vUv.x - 0.25);
      if (u > uArc) discard;
      float edge = smoothstep(0.0, 0.015, uArc - u);
      float facing = pow(max(dot(vN, vView), 0.0), 0.6);
      vec3 col = uColor * (0.55 + 0.6 * facing);
      gl_FragColor = vec4(col, uAlpha * edge);
    }
  `,
  transparent: true,
  toneMapped: false,
  depthWrite: true,
});

const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.028, 24, 256), ringMat);
ringGroup.add(ring);

// soft glow tube around the ring (helps even when bloom is subtle)
const glowMat = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.035,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
const glow = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.14, 16, 200), glowMat);
ringGroup.add(glow);

/* ------------------------------------------------------------------
 * Dust in the light
 * ------------------------------------------------------------------ */

const dustCount = 700;
const dustGeo = new THREE.BufferGeometry();
const dustPos = new Float32Array(dustCount * 3);
const dustSeed = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 16;
  dustPos[i * 3 + 1] = (Math.random() - 0.5) * 10;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
  dustSeed[i] = Math.random() * Math.PI * 2;
}
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    color: 0xc9d2ff,
    size: 0.018,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  })
);
scene.add(dust);

/* ------------------------------------------------------------------
 * The bust — dark bronze
 * ------------------------------------------------------------------ */

const headPivot = new THREE.Group();
scene.add(headPivot);

const manager = new THREE.LoadingManager();
manager.onProgress = (_url, loaded, total) => {
  const p = Math.round((loaded / total) * 100);
  pctEl.textContent = p;
  loaderEl.style.setProperty("--p", `${p}%`);
};

const texLoader = new THREE.TextureLoader(manager);
const normalMap = texLoader.load("/models/Infinite-Level_02_Tangent_SmoothUV.jpg");
normalMap.colorSpace = THREE.NoColorSpace;

const bronze = new THREE.MeshPhysicalMaterial({
  color: 0x1e1814,
  metalness: 0.88,
  roughness: 0.46,
  normalMap,
  normalScale: new THREE.Vector2(1.1, 1.1),
  clearcoat: 0.12,
  clearcoatRoughness: 0.5,
});

new GLTFLoader(manager).load("/models/LeePerrySmith.glb", (gltf) => {
  const mesh = gltf.scene.children[0];
  mesh.material = bronze;
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const s = 4.6 / size.y;
  mesh.geometry.translate(-center.x, -center.y, -center.z);
  mesh.scale.setScalar(s);
  headPivot.add(mesh);
});

manager.onError = (url) => console.warn("[X-01] asset failed to load:", url);
manager.onLoad = () => {
  setTimeout(() => {
    introStart = performance.now();
    finishLoading();
  }, 400);
};

/* ------------------------------------------------------------------
 * Post-processing
 * ------------------------------------------------------------------ */

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.7, 0.4, 1.0);
composer.addPass(bloom);
composer.addPass(new OutputPass());

/* ------------------------------------------------------------------
 * Scroll → keyframe blending
 * ------------------------------------------------------------------ */

let isMobile = window.innerWidth < 860;

const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function sample(p) {
  const i = Math.max(0, Math.min(KEYS.length - 1, Math.floor(p)));
  const j = Math.min(KEYS.length - 1, i + 1);
  const t = ease(Math.max(0, Math.min(1, p - i)));
  const a = KEYS[i];
  const b = KEYS[j];
  const mx = isMobile ? 0.22 : 1; // squeeze horizontal offsets on phones
  return {
    hx: lerp(a.head[0], b.head[0], t) * mx,
    hy: lerp(a.head[1], b.head[1], t),
    hz: lerp(a.head[2], b.head[2], t),
    rx: lerp(a.rot[0], b.rot[0], t),
    ry: lerp(a.rot[1], b.rot[1], t),
    gx: lerp(a.ring[0], b.ring[0], t) * mx,
    gy: lerp(a.ring[1], b.ring[1], t),
    gz: lerp(a.ring[2], b.ring[2], t),
    rs: lerp(a.rs, b.rs, t),
    tx: lerp(a.tilt[0], b.tilt[0], t),
    ty: lerp(a.tilt[1], b.tilt[1], t),
    ra: lerp(a.ra, b.ra, t),
    arc: lerp(a.arc, b.arc, t),
    key: lerp(a.key, b.key, t),
    cam: lerp(a.cam, b.cam, t) + (isMobile ? 5 : 0),
  };
}

const state = sample(0);
let target = state;

/* pointer parallax */
const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
window.addEventListener("pointermove", (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
});

/* ------------------------------------------------------------------
 * Render loop
 * ------------------------------------------------------------------ */

const clock = new THREE.Clock();

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  target = sample(scrollProgress());
  const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 3.2);
  for (const key in state) state[key] += (target[key] - state[key]) * k;

  pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 2.5));
  pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 2.5));

  // intro: ring draws itself, the bust rises out of the dark
  let intro = 1;
  if (introStart !== null && !reducedMotion) {
    intro = Math.min(1, (performance.now() - introStart) / 2600);
  } else if (introStart === null) {
    intro = 0;
  }
  const introE = 1 - Math.pow(1 - intro, 3);

  const float = reducedMotion ? 0 : Math.sin(time * 0.6) * 0.05;

  headPivot.position.set(state.hx, state.hy + float - (1 - introE) * 0.6, state.hz);
  headPivot.rotation.set(
    state.rx + pointer.sy * 0.08,
    state.ry + pointer.sx * 0.18 + (1 - introE) * 0.5,
    0
  );

  ringGroup.position.set(state.gx, state.gy, state.gz);
  ringGroup.scale.setScalar(state.rs);
  ringGroup.rotation.set(state.tx - pointer.sy * 0.05, state.ty + pointer.sx * 0.08, 0);
  ringMat.uniforms.uArc.value = Math.min(state.arc, introE * 1.0001);
  ringMat.uniforms.uAlpha.value = state.ra;
  ringMat.uniforms.uColor.value.setScalar(2.6 / Math.sqrt(state.rs));
  glowMat.opacity = (0.035 / (state.rs * state.rs)) * state.ra * introE;

  ringLight.position.set(state.gx, state.gy + 0.2 * state.rs, state.gz - 0.4);
  ringLight.intensity = (26 / state.rs) * state.ra * introE;

  keyLight.intensity = 190 * state.key * introE;
  keyLight.target.position.set(state.hx, state.hy, state.hz);
  blueLight.intensity = 18 * introE;

  dust.rotation.y = time * 0.015;
  const pos = dustGeo.attributes.position.array;
  if (!reducedMotion) {
    for (let i = 0; i < dustCount; i++) {
      pos[i * 3 + 1] += Math.sin(time * 0.3 + dustSeed[i]) * 0.0009 + 0.0012;
      if (pos[i * 3 + 1] > 5) pos[i * 3 + 1] = -5;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  camera.position.set(pointer.sx * 0.25, -pointer.sy * 0.15, state.cam);
  camera.lookAt(0, 0, 0);

  composer.render();
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);

window.addEventListener("resize", () => {
  isMobile = window.innerWidth < 860;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloom.setSize(window.innerWidth, window.innerHeight);
});

}

// If WebGL is missing or the scene throws, fall back to the CSS-only version
// so the page never gets stuck on the loader.
if (webglAvailable()) {
  try {
    initScene();
  } catch (err) {
    console.error("[X-01] 3D scene failed, using fallback:", err);
    document.body.classList.add("no-webgl");
    finishLoading();
  }
} else {
  document.body.classList.add("no-webgl");
  setTimeout(finishLoading, 300);
}

// Last-resort safety net: never keep the loader up longer than 12s.
setTimeout(() => {
  if (!loaded) {
    introStart = performance.now();
    finishLoading();
  }
}, 12000);

/* ------------------------------------------------------------------
 * UI: reveals, pager, nav, menu, countdown
 * ------------------------------------------------------------------ */

const reveals = [...document.querySelectorAll(".reveal")];
const io = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (e.isIntersecting && !document.body.classList.contains("is-loading")) {
        e.target.classList.add("is-in");
      } else if (!e.isIntersecting) {
        e.target.classList.remove("is-in");
      }
    }
  },
  { threshold: 0.25 }
);
reveals.forEach((el) => io.observe(el));

function revealVisible() {
  for (const el of document.querySelectorAll(".reveal")) {
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.85 && r.bottom > 0) el.classList.add("is-in");
  }
}

const pagerItems = [...document.querySelectorAll("#pager li")];
const pagerNum = document.getElementById("pager-num");
const navLinks = [...document.querySelectorAll(".nav__links a")];
let current = -1;

function updateActive() {
  const idx = Math.max(0, Math.min(sections.length - 1, Math.round(scrollProgress())));
  if (idx === current) return;
  current = idx;
  pagerItems.forEach((li, i) => li.classList.toggle("is-active", i === idx));
  pagerNum.textContent = String(idx + 1).padStart(2, "0");
  // nav: highlight the closest chapter link at or before this section
  let best = navLinks[0];
  for (const a of navLinks) if (Number(a.dataset.goto) <= idx) best = a;
  navLinks.forEach((a) => a.classList.toggle("is-active", a === best));
}
window.addEventListener("scroll", updateActive, { passive: true });
updateActive();

const menu = document.getElementById("menu");
const menuBtn = document.getElementById("menu-btn");
function setMenu(open) {
  menu.classList.toggle("is-open", open);
  menu.setAttribute("aria-hidden", String(!open));
  menuBtn.setAttribute("aria-expanded", String(open));
}
menuBtn.addEventListener("click", () => setMenu(!menu.classList.contains("is-open")));
window.addEventListener("keydown", (e) => e.key === "Escape" && setMenu(false));

document.querySelectorAll("[data-goto]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    setMenu(false);
    const s = sections[Number(el.dataset.goto)];
    if (s) window.scrollTo({ top: s.offsetTop, behavior: reducedMotion ? "auto" : "smooth" });
  });
});

const cd = {
  d: document.querySelector('[data-unit="d"]'),
  h: document.querySelector('[data-unit="h"]'),
  m: document.querySelector('[data-unit="m"]'),
  s: document.querySelector('[data-unit="s"]'),
};
function updateCountdown() {
  let diff = Math.max(0, RETURN_DATE.getTime() - Date.now());
  const d = Math.floor(diff / 86400000);
  diff -= d * 86400000;
  const h = Math.floor(diff / 3600000);
  diff -= h * 3600000;
  const m = Math.floor(diff / 60000);
  diff -= m * 60000;
  const s = Math.floor(diff / 1000);
  cd.d.textContent = String(d).padStart(3, "0");
  cd.h.textContent = String(h).padStart(2, "0");
  cd.m.textContent = String(m).padStart(2, "0");
  cd.s.textContent = String(s).padStart(2, "0");
}
updateCountdown();
setInterval(updateCountdown, 1000);
