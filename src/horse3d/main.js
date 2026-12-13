// 3D horse hero: the gold galloping horse over a blurred photo of the farm.
// Drag sideways to turn him, tap him to see the farm sharp. The page scrolls normally.
// Bundled to static/assets/horse3d.js with `npm run horse` (three.js is not loaded on other pages).
// Model: Horse.glb from the three.js examples (MIT).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const $ = (s) => document.querySelector(s);
const body = document.body;
const canvas = $('#stage');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const card = $('#reveal');

function openCard(focus = true) {
  body.classList.add('revealed');
  card.hidden = false;
  if (focus) card.querySelector('h2').focus({ preventScroll: true });
}
function closeCard() {
  body.classList.remove('revealed');
  card.hidden = true;
}
$('#back').addEventListener('click', () => { closeCard(); $('#tap-horse').focus(); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !card.hidden && !body.classList.contains('no-gl')) closeCard(); });

const fail = (e) => { if (e) console.error('3D horse:', e); body.classList.add('no-gl'); openCard(false); };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: devicePixelRatio < 2, powerPreference: 'high-performance' });
} catch { fail(); }
if (renderer) start(); else $('#tap-horse').addEventListener('click', () => openCard());

function start() {
  // frame budget: start at <=1.5x pixels and step down while frames run slower than ~40 fps
  const MAX_PR = Math.min(devicePixelRatio, 1.5);
  let pr = MAX_PR;
  renderer.setPixelRatio(pr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.08,
    autoRotate: !reduce, autoRotateSpeed: 0.9, rotateSpeed: 0.6,
    minPolarAngle: Math.PI * 0.43, maxPolarAngle: Math.PI * 0.43, // sideways only, so vertical swipes scroll the page
  });
  canvas.style.touchAction = 'pan-y';

  // warm key light and a cool rim to cut the gold silhouette out of the photo
  scene.add(new THREE.HemisphereLight(0xfff1dc, 0x3a2a1c, 0.7));
  const key = new THREE.DirectionalLight(0xffe0b0, 2.6);
  key.position.set(3, 5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xbcd0ff, 2.2);
  rim.position.set(-4, 3, -5);
  scene.add(rim);

  const radial = (stops) => {
    const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    stops.forEach(([o, col]) => grd.addColorStop(o, col));
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const flat = (tex, opacity = 1) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity });
  // contact shadow under the hooves (a gradient, not a shadow map: cheap on phones)
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3.6), flat(radial([[0, 'rgba(10,6,3,.75)'], [0.55, 'rgba(10,6,3,.3)'], [1, 'rgba(10,6,3,0)']])));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.005;
  scene.add(shadow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 96), new THREE.MeshBasicMaterial({ color: 0xe3c784, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);

  // the gold galloping horse, scaled to 3 m nose to tail so the framing below fits
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xc9a55a, metalness: 1, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  let horse, mixer, gallop, hit, fastT;
  new GLTFLoader().load(canvas.dataset.model, (gltf) => {
    horse = gltf.scene;
    horse.traverse((o) => { if (o.isMesh) { o.material = gold; o.frustumCulled = false; } });
    // the gallop poses live in morph targets, so measure those, not the rest pose
    horse.updateMatrixWorld(true);
    const box = new THREE.Box3(), v = new THREE.Vector3();
    horse.traverse((o) => {
      if (!o.isMesh) return;
      for (const attr of [o.geometry.attributes.position, ...(o.geometry.morphAttributes.position || [])]) {
        for (let i = 0; i < attr.count; i += 3) box.expandByPoint(v.fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld));
      }
    });
    const dim = box.getSize(new THREE.Vector3()), k = 3 / Math.max(dim.x, dim.z);
    const pivot = new THREE.Group();
    horse.position.sub(box.getCenter(new THREE.Vector3())).add(new THREE.Vector3(0, dim.y / 2, 0));
    pivot.add(horse);
    pivot.scale.setScalar(k);
    scene.add(pivot);

    hit = new THREE.Mesh(new THREE.BoxGeometry(dim.x * k, dim.y * k, dim.z * k), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = (dim.y * k) / 2;
    scene.add(hit);

    mixer = new THREE.AnimationMixer(horse);
    gallop = mixer.clipAction(gltf.animations[0]);
    gallop.timeScale = reduce ? 0.25 : 0.55;
    gallop.play();
    controls.target.set(0, (dim.y * k) * 0.55, 0);
    fit();
    body.classList.add('ready');
  }, undefined, fail);

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // keep the whole horse (3.2 m long, 2.2 m tall) in frame on any screen shape
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dist = Math.max(2.6 / (2 * t), 3.7 / (2 * t * camera.aspect)) * (w < h ? 0.85 : 1.25);
    const dir = camera.position.clone().sub(controls.target);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) dir.set(-1, 0, 0.6); // three-quarter view from the mane side, head towards the viewer
    dir.normalize();
    const polar = Math.PI * 0.43;
    camera.position.copy(controls.target).add(dir.multiplyScalar(Math.sin(polar) * dist)).add(new THREE.Vector3(0, Math.cos(polar) * dist, 0));
    controls.update();
  }
  new ResizeObserver(fit).observe(canvas);

  // tap (not drag) on the horse: he speeds up, a ripple, the farm comes into focus
  const ray = new THREE.Raycaster();
  let down = null, idleT;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleT); });
  controls.addEventListener('end', () => { idleT = setTimeout(() => { controls.autoRotate = !reduce; }, 4000); });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !hit) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), quick = performance.now() - down.t < 500;
    down = null;
    if (moved > 8 || !quick) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    if (ray.intersectObject(hit).length) reveal();
  });
  $('#tap-horse').addEventListener('click', reveal);

  let rippleT = -1;
  function reveal() {
    rippleT = 0;
    if (gallop && !reduce) {
      clearTimeout(fastT);
      gallop.timeScale = 1.5;
      fastT = setTimeout(() => { gallop.timeScale = 0.55; }, 2200);
    }
    setTimeout(() => openCard(), reduce ? 0 : 450);
  }

  // render only while the hero is on screen and the tab is visible
  const clock = new THREE.Clock();
  let slow = 0, fast = 0, onScreen = true;
  const loop = () => {
    const raw = clock.getDelta(), dt = Math.min(raw, 0.05);
    // adaptive resolution: keep well above 24 fps
    if (raw > 1 / 40) slow++; else if (raw < 1 / 55) fast++;
    if (slow > 20 && pr > 0.5) { pr = Math.max(0.5, pr - 0.25); renderer.setPixelRatio(pr); fit(); slow = fast = 0; }
    else if (fast > 240 && pr < MAX_PR) { pr = Math.min(MAX_PR, pr + 0.125); renderer.setPixelRatio(pr); fit(); slow = fast = 0; }
    if (slow + fast > 300) slow = fast = 0;

    mixer?.update(dt);
    controls.update();
    if (rippleT >= 0) {
      rippleT += dt;
      const k = Math.min(rippleT / 1.1, 1);
      ring.scale.setScalar(0.8 + k * 1.8);
      ring.material.opacity = 0.9 * (1 - k);
      if (k === 1) rippleT = -1;
    }
    renderer.render(scene, camera);
  };
  const run = () => { const on = onScreen && !document.hidden; renderer.setAnimationLoop(on ? loop : null); if (on) clock.getDelta(); };
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; run(); }).observe(canvas);
  document.addEventListener('visibilitychange', run);
  window.__h3d = { get pr() { return pr; } }; // read by the perf check
}
