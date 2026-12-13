// 3D horse prototype: drag to turn, tap the horse to reveal the farm.
// Bundled to static/assets/horse3d.js with `npm run horse` (three.js is not loaded on other pages).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#stage');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fail = () => { document.body.classList.add('no-gl', 'revealed'); $('#reveal').hidden = false; };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch { fail(); }

if (renderer) start();

function start() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enablePan: false, enableDamping: true, dampingFactor: 0.08,
    autoRotate: !reduce, autoRotateSpeed: 1.4, rotateSpeed: 0.7,
    minPolarAngle: Math.PI * 0.22, maxPolarAngle: Math.PI * 0.5,
  });

  scene.add(new THREE.HemisphereLight(0xfff4dd, 0x0e1f40, 0.9));
  const key = new THREE.DirectionalLight(0xffe2a8, 2.2);
  key.position.set(300, 500, 400);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fb0ff, 1.4);
  rim.position.set(-400, 200, -300);
  scene.add(rim);

  // soft gold glow under the horse, and a ring that ripples out on tap
  const glowTex = (() => {
    const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grd.addColorStop(0, 'rgba(201,165,90,0.55)');
    grd.addColorStop(0.45, 'rgba(201,165,90,0.18)');
    grd.addColorStop(1, 'rgba(201,165,90,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
  glow.rotation.x = -Math.PI / 2;
  scene.add(glow);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.5, 96), new THREE.MeshBasicMaterial({ color: 0xe3c784, transparent: true, opacity: 0, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  scene.add(ring);

  const gold = new THREE.MeshPhysicalMaterial({ color: 0xc9a55a, metalness: 1, roughness: 0.26, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  let horse, hitBox, mixer, action, size = 1;

  new GLTFLoader().load($('#stage').dataset.model, (gltf) => {
    horse = gltf.scene;
    horse.traverse((o) => { if (o.isMesh) o.material = gold; });
    // the gallop poses live in morph targets, so measure those, not the rest pose
    horse.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    horse.traverse((o) => {
      if (!o.isMesh) return;
      for (const attr of [o.geometry.attributes.position, ...(o.geometry.morphAttributes.position || [])]) {
        for (let i = 0; i < attr.count; i += 3) box.expandByPoint(v.fromBufferAttribute(attr, i).applyMatrix4(o.matrixWorld));
      }
    });
    const dim = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    horse.position.sub(center).add(new THREE.Vector3(0, dim.y / 2, 0));
    size = Math.max(dim.x, dim.y, dim.z);
    scene.add(horse);

    hitBox = new THREE.Mesh(new THREE.BoxGeometry(dim.x, dim.y, dim.z), new THREE.MeshBasicMaterial({ visible: false }));
    hitBox.position.y = dim.y / 2;
    scene.add(hitBox);

    glow.scale.setScalar(size * 1.05);
    ring.scale.setScalar(size * 0.9);
    controls.target.set(0, dim.y * 0.42, 0);
    controls.minDistance = size * 1.0;
    controls.maxDistance = size * 3.2;
    fit();

    mixer = new THREE.AnimationMixer(horse);
    action = mixer.clipAction(gltf.animations[0]);
    action.timeScale = reduce ? 0.25 : 0.55;
    action.play();
    document.body.classList.add('ready');
  }, undefined, fail);

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const dist = size * (w < h ? 2.05 : 1.4); // phones are tall: step back
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1) dir.set(0.9, 0.6, 1);
    camera.position.copy(controls.target).add(dir.normalize().multiplyScalar(dist));
  }
  new ResizeObserver(fit).observe(canvas);

  // tap (not drag) on the horse reveals the farm
  const ray = new THREE.Raycaster();
  let down = null, idleT;
  controls.addEventListener('start', () => { controls.autoRotate = false; clearTimeout(idleT); });
  controls.addEventListener('end', () => { idleT = setTimeout(() => { controls.autoRotate = !reduce; }, 4000); });
  canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  canvas.addEventListener('pointerup', (e) => {
    if (!down || !hitBox) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 500;
    down = null;
    if (moved > 8 || !quick) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    if (ray.intersectObject(hitBox).length) reveal();
    else nudge();
  });
  $('#tap-horse').addEventListener('click', reveal);

  let rippleT = -1;
  function reveal() {
    rippleT = 0;
    if (action) action.timeScale = reduce ? 0.25 : 1.5;
    setTimeout(() => {
      document.body.classList.add('revealed');
      $('#reveal').hidden = false;
      $('#reveal h2').focus();
    }, reduce ? 0 : 650);
  }
  function nudge() {
    const hint = $('.hint');
    hint.classList.remove('nudge'); void hint.offsetWidth; hint.classList.add('nudge');
  }
  $('#back').addEventListener('click', () => {
    document.body.classList.remove('revealed', 'sharp');
    $('#reveal').hidden = true;
    if (action) action.timeScale = reduce ? 0.25 : 0.55;
    $('#tap-horse').focus();
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#reveal').hidden) $('#back').click(); });

  const clock = new THREE.Clock();
  const loop = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    mixer?.update(dt);
    controls.update();
    if (rippleT >= 0) {
      rippleT += dt;
      const k = Math.min(rippleT / 1.1, 1);
      ring.scale.setScalar(size * (0.6 + k * 1.6));
      ring.material.opacity = 0.9 * (1 - k);
      if (k === 1) rippleT = -1;
    }
    renderer.render(scene, camera);
  };
  renderer.setAnimationLoop(loop);
  document.addEventListener('visibilitychange', () => renderer.setAnimationLoop(document.hidden ? null : loop));
}

// both cases: hold to see the photo sharp
const sharp = $('#sharp');
const setSharp = (on) => document.body.classList.toggle('sharp', on);
sharp.addEventListener('click', () => { const on = !document.body.classList.contains('sharp'); setSharp(on); sharp.setAttribute('aria-pressed', String(on)); });
