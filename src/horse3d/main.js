// 3D horse hero: a bay Arabian over a blurred photo of the farm.
// Drag sideways to turn him, tap him to see the farm sharp. The page scrolls normally.
// Bundled to static/assets/horse3d.js with `npm run horse` (three.js is not loaded on other pages).
// Model: CC0 "Rigged Horse" (Lyndon Daniels, rig ChadM), see assets/models/HORSE-LICENSE.md.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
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
  scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, {
    enablePan: false, enableZoom: false, enableDamping: true, dampingFactor: 0.08,
    autoRotate: !reduce, autoRotateSpeed: 0.9, rotateSpeed: 0.6,
    minPolarAngle: Math.PI * 0.43, maxPolarAngle: Math.PI * 0.43, // sideways only, so vertical swipes scroll the page
  });
  canvas.style.touchAction = 'pan-y';

  // warm sun from the front-left, cool rim behind to cut the silhouette out of the photo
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

  let horse, mixer, idle, trot, hit, tailMesh, neck, head;
  // proud carriage: lift the neck, tuck the nose (applied on top of whatever clip plays)
  const X = new THREE.Vector3(1, 0, 0), pq = new THREE.Quaternion(), dq = new THREE.Quaternion();
  const lift = (b, ang) => { b.parent.getWorldQuaternion(pq); dq.setFromAxisAngle(X, ang); b.quaternion.premultiply(pq.clone().invert().multiply(dq).multiply(pq)); };
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loader.load(canvas.dataset.model, (gltf) => {
    horse = gltf.scene;
    horse.scale.set(0.93, 1, 0.97); // a touch finer and shorter-backed, closer to an Arabian
    horse.updateMatrixWorld(true);
    const bone = (n) => horse.getObjectByName(n); // three strips the dots from bone names
    horse.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; // skinned bounds lag the pose
      if (o.material.name === 'HorseSkin') coat(o.material);
    });
    // Arabian lines on a draft-horse body: finer lower legs and a smaller head (bone scale; the clips only rotate)
    for (const n of ['Bone_L002', 'Bone_R002', 'Bone_L005', 'Bone_R005']) bone(n)?.scale.set(0.8, 1, 0.8);
    for (const n of ['Bone_L001', 'Bone_R001', 'Bone_L004', 'Bone_R004']) bone(n)?.scale.set(0.9, 1, 0.9);
    bone('Bone002')?.scale.setScalar(0.9);
    neck = bone('Bone001'); head = bone('Bone002');
    horse.updateMatrixWorld(true);
    tailMesh = addHair(bone, horse);
    scene.add(horse);

    hit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 3.1), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.1;
    scene.add(hit);

    mixer = new THREE.AnimationMixer(horse);
    const clip = (n) => { const c = gltf.animations.find((a) => a.name === n); c.tracks = c.tracks.filter((t) => !t.name.endsWith('.scale')); return c; }; // keep our bone scales
    idle = mixer.clipAction(clip('Idle'));
    trot = mixer.clipAction(clip('Trot'));
    idle.play();
    controls.target.set(0, 1.4, 0);
    fit();
    body.classList.add('ready');
  }, undefined, fail);

  // bay coat: deeper red-brown body, black points (lower legs), satin sheen
  function coat(m) {
    m.roughness = 0.5;
    m.envMapIntensity = 0.8;
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float vRestY;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestY = position.y;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vRestY;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          diffuseColor.rgb *= vec3(0.96, 0.8, 0.68);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028, 0.02, 0.016), smoothstep(0.6, 0.38, vRestY));`);
    };
  }

  // mane, forelock and tail: alpha-tested ribbons parented to the bones, so they move with the neck and tail
  function addHair(bone, horse) {
    const tex = (() => {
      const c = Object.assign(document.createElement('canvas'), { width: 64, height: 256 });
      const g = c.getContext('2d');
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * 64, len = 150 + Math.random() * 106;
        const grd = g.createLinearGradient(0, 0, 0, len);
        grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.8, 'rgba(255,255,255,.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.strokeStyle = grd; g.lineWidth = 1 + Math.random() * 2;
        g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + (Math.random() - 0.5) * 10, len / 2, x + (Math.random() - 0.5) * 16, len); g.stroke();
      }
      const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
    })();
    const mat = new THREE.MeshStandardMaterial({ color: 0x120a06, roughness: 0.75, metalness: 0, alphaMap: tex, alphaTest: 0.35, side: THREE.DoubleSide });

    // one strip = a ribbon along a list of world points, built in the bone's space
    const strips = (owner, list) => {
      // points are in the model's own (unscaled) space
      const inv = horse.matrixWorld.clone().invert().multiply(owner.matrixWorld).invert();
      const pos = [], uv = [], idx = [];
      for (const { pts, w, side } of list) {
        const base = pos.length / 3;
        pts.forEach((p, i) => {
          const t = i / (pts.length - 1), half = (w * (1 - t * 0.55)) / 2;
          for (const s of [-1, 1]) {
            const v = p.clone().add(side.clone().multiplyScalar(s * half)).applyMatrix4(inv);
            pos.push(v.x, v.y, v.z); uv.push(s < 0 ? 0 : 1, t);
          }
          if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false;
      owner.add(mesh);
      return mesh;
    };
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const crest = (z) => V(0, 1.9 + 0.21 * Math.min(1, Math.max(0, (z - 0.1) / 0.95)) ** 0.8, z); // measured top line of the neck
    const rnd = (a, b) => a + Math.random() * (b - a);

    // mane: falls to the horse's right, longer mid-neck
    const neck = [], withers = [];
    for (let z = 0.08; z <= 1.12; z += 0.018) {
      for (let k = 0; k < 4; k++) {
        const top = crest(z + rnd(-0.01, 0.01)).add(V(-rnd(0, 0.03), rnd(-0.01, 0.02), 0));
        const L = 0.15 + 0.09 * Math.sin(Math.PI * Math.min(1, z / 1.1)) + rnd(-0.03, 0.03);
        const out = rnd(0.07, 0.1), pts = [];
        for (let i = 0; i <= 6; i++) {
          const t = i / 6;
          pts.push(top.clone().add(V(-(out * Math.pow(t, 0.6) + 0.015), -L * t, -0.04 * t + rnd(-0.01, 0.01) * t)));
        }
        (z < 0.22 ? withers : neck).push({ pts, w: rnd(0.06, 0.085), side: V(0, 0, 1) });
      }
    }
    strips(bone('Bone'), withers);
    strips(bone('Bone001'), neck);

    // forelock over the forehead
    const fore = [];
    for (let k = 0; k < 7; k++) {
      const top = V(rnd(-0.03, 0.03), 2.15, 1.17 + rnd(-0.02, 0.02)), pts = [];
      for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(top.clone().add(V(rnd(-0.01, 0.01) * t, -0.2 * t, 0.09 * Math.sqrt(t)))); }
      fore.push({ pts, w: 0.05, side: V(1, 0, 0) });
    }
    strips(bone('Bone002'), fore);

    // tail: carried high off the croup, then falling, the Arabian way
    const tail = [];
    for (let k = 0; k < 60; k++) {
      const a = rnd(0, Math.PI * 2), r = rnd(0, 0.045), spread = rnd(0.04, 0.16);
      const root = V(Math.cos(a) * r, 1.66 + Math.sin(a) * r * 0.6, -1.45);
      const drop = rnd(0.75, 1.0), reach = rnd(0.2, 0.32), pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        pts.push(root.clone().add(V(Math.cos(a) * spread * t, 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.8)) - drop * t * t, -reach * Math.sin(t * Math.PI * 0.6) - Math.abs(Math.sin(a)) * spread * 0.6 * t)));
      }
      const side = V(Math.cos(a + Math.PI / 2), 0, Math.sin(a + Math.PI / 2) * 0.5).normalize();
      tail.push({ pts, w: rnd(0.05, 0.075), side });
    }
    return strips(bone('Bone004'), tail);
  }

  function fit() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // keep the whole horse (3.2 m long, 2.2 m tall) in frame on any screen shape
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const dist = Math.max(2.6 / (2 * t), 3.7 / (2 * t * camera.aspect)) * (w < h ? 1.0 : 1.6);
    const dir = camera.position.clone().sub(controls.target);
    dir.y = 0;
    if (dir.lengthSq() < 0.0001) dir.set(-1, 0, 0.6); // three-quarter view from the mane side, head towards the viewer
    dir.normalize();
    const polar = Math.PI * 0.43;
    camera.position.copy(controls.target).add(dir.multiplyScalar(Math.sin(polar) * dist)).add(new THREE.Vector3(0, Math.cos(polar) * dist, 0));
    controls.update();
  }
  new ResizeObserver(fit).observe(canvas);

  // tap (not drag) on the horse: a few trot steps, a ripple, the farm comes into focus
  const ray = new THREE.Raycaster();
  let down = null, idleT, trotT;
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
    if (trot && !reduce) {
      clearTimeout(trotT);
      trot.reset().play();
      idle.crossFadeTo(trot, 0.3, false);
      trotT = setTimeout(() => { idle.reset().play(); trot.crossFadeTo(idle, 0.5, false); }, 2200);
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

    if (mixer) { mixer.update(dt); horse.updateMatrixWorld(true); lift(neck, -0.42); lift(head, 0.3); }
    if (tailMesh && !reduce) tailMesh.rotation.y = Math.sin(clock.elapsedTime * 1.3) * 0.06;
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
