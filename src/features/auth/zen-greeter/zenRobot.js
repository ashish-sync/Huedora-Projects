/** Zen in 3D: original artwork built from simple shapes, after ZenIcon. Loaded only once the login form is on screen. */
import {
  CapsuleGeometry, CylinderGeometry, DirectionalLight, Group, HemisphereLight, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PMREMGenerator, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const HIDDEN = -3.2;

/** Saving power: full speed only just after something happens, half speed after that, then no drawing at all. */
const LIVELY_MS = 2500;
const REST_MS = 15000;
const LIVELY_GAP = 14;
const CALM_GAP = 30;

const RESTING = { x: 1.42, y: -1.24, z: 0.75, turn: 0.12, tilt: 0, fist: 0 };

/** Where the hands go and how the face looks. `right` is the hand on the right of the screen; left out, it mirrors the left. */
const MOODS = {
  idle: { left: RESTING, look: 'pointer', face: 'smile' },
  wave: { left: RESTING, right: { x: 1.62, y: 0.42, z: 0.5, turn: 0, tilt: 0, fist: 0 }, look: 'pointer', face: 'happy' },
  bye: { left: { x: 1.62, y: 0.42, z: 0.5, turn: 0, tilt: 0, fist: 0 }, look: [0, 0.05], face: 'happy' },
  email: { left: RESTING, look: [-0.1, -0.75], face: 'smile' },
  password: { left: { x: 0.4, y: 0.3, z: 1.32, turn: -0.12, tilt: 0.1, fist: 0 }, look: [0, -0.12], face: 'smile' },
  wrong: { left: RESTING, look: [0, -0.2], face: 'sad' },
  right: { left: RESTING, right: { x: 1.62, y: 0.2, z: 0.8, turn: 0, tilt: 0, fist: 1 }, look: [0, 0.05], face: 'happy' },
};

function buildHand(material, side) {
  const hand = new Group();
  const palm = new Mesh(new RoundedBoxGeometry(0.56, 0.46, 0.26, 5, 0.12), material);
  const fingers = [-0.18, 0, 0.18].map((x, i) => {
    const finger = new Mesh(new CapsuleGeometry(0.092, 0.24, 6, 14), material);
    finger.position.set(x, 0.3 + (i === 1 ? 0.05 : 0), 0);
    return finger;
  });
  const thumb = new Mesh(new CapsuleGeometry(0.09, 0.18, 6, 14), material);
  hand.add(palm, ...fingers, thumb);
  hand.userData = { fingers, thumb, side, fist: 0 };
  return hand;
}

/** 0 is an open hand, 1 a thumbs up. */
function closeHand(hand, fist) {
  const { fingers, thumb, side } = hand.userData;
  hand.userData.fist = fist;
  fingers.forEach((finger, i) => {
    // Open: side by side. Closed: folded across the palm, one above the other.
    finger.position.set(
      MathUtils.lerp((i - 1) * 0.18, 0, fist),
      MathUtils.lerp(0.3 + (i === 1 ? 0.05 : 0), (1 - i) * 0.155, fist),
      fist * 0.15,
    );
    finger.rotation.z = (fist * Math.PI) / 2;
  });
  thumb.position.set(-side * MathUtils.lerp(0.33, 0.13, fist), MathUtils.lerp(0.06, 0.34, fist), 0);
  thumb.rotation.z = side * MathUtils.lerp(0.75, 0.12, fist);
  thumb.scale.set(1 + fist * 0.35, 1 + fist * 0.1, 1 + fist * 0.35);
}

function buildZen() {
  const shell = new MeshStandardMaterial({ color: '#f4f8ff', roughness: 0.28, metalness: 0.05 });
  const blue = new MeshStandardMaterial({ color: '#1a6fe8', roughness: 0.32, metalness: 0.15 });
  const deep = new MeshStandardMaterial({ color: '#0b4fbf', roughness: 0.4, metalness: 0.2 });
  const glass = new MeshStandardMaterial({ color: '#0b1d3a', roughness: 0.12, metalness: 0.35 });
  const light = new MeshBasicMaterial({ color: '#7fd4ff' });
  const add = (parent, geometry, material, x = 0, y = 0, z = 0) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const zen = new Group();
  const body = add(zen, new RoundedBoxGeometry(1.9, 1.5, 1.1, 6, 0.5), shell, 0, -1.6, 0);
  add(zen, new CylinderGeometry(0.3, 0.36, 0.3, 24), deep, 0, -0.78, 0);

  const head = new Group();
  head.position.y = 0.2;
  zen.add(head);
  add(head, new RoundedBoxGeometry(2.1, 1.7, 1.5, 8, 0.55), shell);
  add(head, new RoundedBoxGeometry(1.7, 1.16, 0.4, 8, 0.19), glass, 0, -0.03, 0.62);

  // Headset
  const band = add(head, new TorusGeometry(1.13, 0.085, 12, 48, Math.PI), blue, 0, 0.02, 0);
  band.scale.y = 0.92;
  [-1, 1].forEach((side) => {
    const cup = add(head, new CylinderGeometry(0.36, 0.36, 0.26, 32), blue, side * 1.14, -0.02, 0);
    cup.rotation.z = Math.PI / 2;
    const cap = add(head, new CylinderGeometry(0.2, 0.2, 0.05, 28), deep, side * 1.29, -0.02, 0);
    cap.rotation.z = Math.PI / 2;
  });
  const boom = add(head, new TorusGeometry(0.62, 0.035, 8, 24, Math.PI / 2), deep, -0.62, -0.3, 0.42);
  boom.rotation.set(0.35, 0.5, Math.PI);
  add(head, new SphereGeometry(0.085, 18, 14), blue, -0.56, -0.92, 0.72);

  // Face: open eyes, closed happy eyes, mouth
  const face = new Group();
  face.position.set(0, 0, 0.84);
  head.add(face);
  const open = [-0.36, 0.36].map((x) => add(face, new CapsuleGeometry(0.105, 0.13, 6, 18), light, x, 0.1, 0));
  open.forEach((eye) => { eye.scale.z = 0.3; });
  const closed = [-0.36, 0.36].map((x) => add(face, new TorusGeometry(0.14, 0.042, 10, 24, Math.PI), light, x, 0.04, 0));
  const mouth = add(face, new TorusGeometry(0.17, 0.034, 10, 28, Math.PI), light, 0, -0.2, 0);

  const hands = [-1, 1].map((side) => {
    const hand = buildHand(blue, side);
    hand.position.set(side * RESTING.x, RESTING.y - 1, RESTING.z);
    closeHand(hand, 0);
    zen.add(hand);
    return hand;
  });
  return { zen, body, head, face, open, closed, mouth, hands };
}

/** Throws when the device cannot draw 3D. `still` draws each pose once, without moving. */
export function createZenRobot(canvas, { still = false } = {}) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new Scene();
  const environments = new PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = environments.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.45;
  scene.add(new HemisphereLight('#ffffff', '#8fb4ea', 0.8));
  const sun = new DirectionalLight('#ffffff', 1.5);
  sun.position.set(-2.5, 4, 5);
  scene.add(sun);
  const camera = new PerspectiveCamera(26, 1, 0.1, 40);
  camera.position.set(0, 0.2, 7);
  camera.lookAt(0, 0.02, 0);

  const { zen, body, head, face, open, closed, mouth, hands } = buildZen();
  zen.position.y = still ? 0 : HIDDEN;
  scene.add(zen);

  let mood = 'idle';
  let moodStart = 0;
  let pointer = [0, 0];
  let nextBlink = 2.5;
  let frame = 0;
  let last = 0;
  let time = 0;
  let lastActive = performance.now();
  let disposed = false;

  function pose(step) {
    const now = MOODS[mood];
    const since = time - moodStart;
    // `pull` closes the same share of the distance each second, whatever the frame rate.
    const pull = (from, to, speed) => (still ? to : MathUtils.damp(from, to, speed, step));
    const sway = still ? 0 : Math.sin(time * 1.8);

    zen.position.y = pull(zen.position.y, 0, 5);
    body.rotation.z = sway * 0.012;

    const [lookX, lookY] = now.look === 'pointer' ? pointer : now.look;
    const shake = mood === 'wrong' && !still && since < 1.1 ? Math.sin(since * 17) * 0.42 * (1 - since / 1.1) : 0;
    head.rotation.y = pull(head.rotation.y, lookX * 0.5 + shake, shake ? 30 : 7);
    head.rotation.x = pull(head.rotation.x, -lookY * 0.32, 7);
    head.rotation.z = pull(head.rotation.z, mood === 'wave' || mood === 'right' ? -0.1 : 0, 5);
    head.position.y = 0.2 + sway * 0.025;
    face.position.x = pull(face.position.x, lookX * 0.13, 10);
    face.position.y = pull(face.position.y, lookY * 0.1, 10);

    hands.forEach((hand, i) => {
      const side = i ? 1 : -1;
      const to = (i && now.right) || now.left;
      const waves = mood === 'bye' || (mood === 'wave' && i);
      const waving = waves && !still ? side * Math.sin(since * 9) * 0.38 : 0;
      const speed = mood === 'password' ? 13 : 9;
      hand.position.x = pull(hand.position.x, side * to.x, speed);
      hand.position.y = pull(hand.position.y, to.y + sway * 0.02, speed);
      hand.position.z = pull(hand.position.z, to.z, speed);
      hand.rotation.y = pull(hand.rotation.y, side * to.turn, speed);
      hand.rotation.z = pull(hand.rotation.z, side * to.tilt + waving, 14);
      closeHand(hand, pull(hand.userData.fist, to.fist, 12));
    });

    if (time > nextBlink + 0.13) nextBlink = time + 2 + Math.random() * 3;
    const blinking = !still && time > nextBlink;
    const happy = now.face === 'happy';
    const sad = now.face === 'sad';
    open.forEach((eye, i) => {
      eye.visible = !happy;
      eye.scale.y = blinking ? 0.12 : 1;
      eye.rotation.z = sad ? (i ? 0.35 : -0.35) : 0;
    });
    closed.forEach((eye) => { eye.visible = happy; });
    mouth.rotation.z = sad ? 0 : Math.PI;
    mouth.position.y = sad ? -0.34 : -0.2;
    mouth.scale.setScalar(happy ? 1.25 : 1);
  }

  function draw(now) {
    frame = 0;
    if (disposed) return;
    const quiet = performance.now() - lastActive;
    if (last && now - last < (quiet < LIVELY_MS ? LIVELY_GAP : CALM_GAP)) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const step = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    time += step;
    pose(step);
    renderer.render(scene, camera);
    const resting = quiet > REST_MS && time < nextBlink;
    if (!still && !resting && !document.hidden) frame = requestAnimationFrame(draw);
  }
  const wake = () => {
    lastActive = performance.now();
    if (disposed || frame) return;
    last = 0;
    frame = requestAnimationFrame(draw);
  };

  function fit() {
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return;
    renderer.setSize(clientWidth, clientHeight, false);
    camera.aspect = clientWidth / clientHeight;
    camera.updateProjectionMatrix();
    wake();
  }
  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  fit();

  return {
    setMood(next) {
      if (next === mood) return;
      mood = next;
      moodStart = time;
      wake();
    },
    /** Each from -1 to 1: left to right, down to up. */
    lookAt(x, y) {
      pointer = [x, y];
      if (!still) wake();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      sizes.disconnect();
      document.removeEventListener('visibilitychange', wake);
      scene.traverse((object) => {
        object.geometry?.dispose();
        object.material?.dispose();
      });
      room.dispose();
      environment.dispose();
      environments.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
