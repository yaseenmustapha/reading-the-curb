// The 3D scene. It shows the same trip the phone is showing: it reads the same
// store, and builds its streets, parked cars and posted signs from the same data.

import { Html } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { createRef, memo, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, DirectionalLight, Fog, Group, InstancedMesh, Matrix4,
  Mesh, Object3D, PerspectiveCamera, Quaternion, Vector3, type BufferGeometry,
} from 'three';
import { DESTINATION, LANDMARKS, ROAD_HALF, STREETS, WED } from '../data/scenario';
import { PhoneApp } from '../phone/PhoneApp';
import { at } from '../rules/engine';
import { angleDelta } from '../sim/geometry';
import { useSim } from '../store/sim';
import {
  T, allSignPosts, buildings, crowns, ground, houses, markings, meters, parkedBoxes, parkedWheels, roofs,
  trunks, vehicle, type Item, type SignPost, type V3,
} from './layout';
import { PLATE_W, labelTexture, pinTexture, plateHeight, plateTexture, skyTexture } from './textures';

// --- Instanced helpers -----------------------------------------------------

const BOX = new BoxGeometry(1, 1, 1);
const WHEEL = new CylinderGeometry(0.5, 0.5, 1, 14).rotateX(Math.PI / 2);
const CROWN = new ConeGeometry(0.5, 1, 7);
const ROOF = new ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4);
const UP = new Vector3(0, 1, 0);

interface InstProps {
  items: Item[];
  geometry?: BufferGeometry;
  cast?: boolean;
  receive?: boolean;
  roughness?: number;
  visible?: boolean;
}

/** Many copies of one shape, each with its own place, size and color. */
const Inst = memo(function Inst({ items, geometry = BOX, cast = false, receive = false, roughness = 0.92, visible = true }: InstProps) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const q = new Quaternion();
    const p = new Vector3();
    const s = new Vector3();
    const c = new Color();
    items.forEach((it, i) => {
      q.setFromAxisAngle(UP, it.r ?? 0);
      m.compose(p.set(...it.p), q, s.set(...it.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, c.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, items.length]} castShadow={cast} receiveShadow={receive} visible={visible} frustumCulled={false}>
      <meshStandardMaterial roughness={roughness} />
    </instancedMesh>
  );
});

// --- The world -------------------------------------------------------------

function Label({ text, position, yaw, width, height, bg, fg }: { text: string; position: V3; yaw: number; width: number; height: number; bg: string; fg: string }) {
  const tex = useMemo(() => labelTexture(text, bg, fg, width / height), [text, bg, fg, width, height]);
  return (
    <mesh position={position} rotation={[0, yaw, 0]}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/** Street-name blades on a pole at each corner, readable from both streets. */
function StreetNames() {
  const corners: { x: number; y: number; ns: string; ew: string }[] = [];
  for (const ns of STREETS.filter((s) => s.axis === 'ns')) {
    for (const ew of STREETS.filter((s) => s.axis === 'ew')) {
      corners.push({ x: ns.at + ROAD_HALF + 1, y: ew.at + ROAD_HALF + 1, ns: ns.name, ew: ew.name });
    }
  }
  return (
    <>
      {corners.map((c) => (
        <group key={`${c.ns}${c.ew}`} position={T(c.x, c.y, 0.16)}>
          <mesh position={[0, 2.2, 0]} castShadow>
            <boxGeometry args={[0.12, 4.4, 0.12]} />
            <meshStandardMaterial color="#6a727e" />
          </mesh>
          {[0, Math.PI].map((flip) => (
            <group key={flip}>
              <Label text={c.ew} position={[0, 4.1, flip ? -0.04 : 0.04]} yaw={flip} width={2.6} height={0.55} bg="#1f5f43" fg="#ffffff" />
              <Label text={c.ns} position={[flip ? -0.04 : 0.04, 3.5, 0]} yaw={Math.PI / 2 + flip} width={2.6} height={0.55} bg="#1f5f43" fg="#ffffff" />
            </group>
          ))}
        </group>
      ))}
    </>
  );
}

function ShopSigns() {
  const coffee = LANDMARKS.find((l) => l.id === 'coffee')!;
  const books = LANDMARKS.find((l) => l.id === 'books')!;
  const market = LANDMARKS.find((l) => l.id === 'market')!;
  return (
    <>
      {/* Coffee shop: faces Main St (west) and Elm St (south) */}
      <Label text={DESTINATION.name} position={T(coffee.x0 - 0.08, (coffee.y0 + coffee.y1) / 2, 5.6)} yaw={-Math.PI / 2} width={20} height={2.2} bg="#3a2418" fg="#ffe9c9" />
      <Label text={DESTINATION.name} position={T((coffee.x0 + coffee.x1) / 2, coffee.y0 - 0.08, 5.6)} yaw={0} width={20} height={2.2} bg="#3a2418" fg="#ffe9c9" />
      <mesh position={T(coffee.x0 - 1.1, DESTINATION.door[1], 3.5)} castShadow>
        <boxGeometry args={[2.2, 0.22, 7]} />
        <meshStandardMaterial color="#f3ead8" />
      </mesh>
      <mesh position={T(coffee.x0 - 0.06, DESTINATION.door[1], 1.3)}>
        <boxGeometry args={[0.1, 2.3, 1.5]} />
        <meshStandardMaterial color="#2c1b12" />
      </mesh>
      <Label text="Downtown Books" position={T((books.x0 + books.x1) / 2, books.y0 - 0.08, 7)} yaw={0} width={18} height={2} bg="#24364f" fg="#ffffff" />
      <Label text="City Market" position={T(market.x0 - 0.08, (market.y0 + market.y1) / 2, 6.4)} yaw={-Math.PI / 2} width={16} height={2} bg="#33411f" fg="#ffffff" />
    </>
  );
}

const SignPostMesh = memo(function SignPostMesh({ post }: { post: SignPost }) {
  const GAP = 0.08;
  const stack = post.plates.reduce((sum, plate) => sum + plateHeight(plate) + GAP, 0);
  // Keep the lowest plate clear of the sidewalk, however many signs the pole carries.
  const top = Math.max(4.5, 1.7 + stack);
  let y = top;
  return (
    <group position={post.p} rotation={[0, post.yaw, 0]}>
      <mesh position={[0, (top + 0.1) / 2, -0.06]} castShadow>
        <boxGeometry args={[0.11, top + 0.1, 0.11]} />
        <meshStandardMaterial color="#77808c" />
      </mesh>
      {post.plates.map((plate, i) => {
        const h = plateHeight(plate);
        const cy = y - h / 2;
        y -= h + GAP;
        return (
          <group key={i} position={[0, cy, 0]}>
            <mesh castShadow>
              <boxGeometry args={[PLATE_W, h, 0.05]} />
              <meshStandardMaterial color="#d9dde2" />
            </mesh>
            <mesh position={[0, 0, 0.03]}>
              <planeGeometry args={[PLATE_W - 0.04, h - 0.04]} />
              <meshBasicMaterial map={plateTexture(plate)} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
});

const World = memo(function World() {
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 300]} receiveShadow>
        <planeGeometry args={[2600, 2600]} />
        <meshStandardMaterial color="#b4c99a" roughness={1} />
      </mesh>
      <Inst items={ground} receive />
      <Inst items={markings} receive roughness={0.7} />
      <Inst items={buildings} cast receive />
      <Inst items={houses} cast receive />
      <Inst items={roofs} geometry={ROOF} cast />
      <Inst items={trunks} cast />
      <Inst items={crowns} geometry={CROWN} cast />
      <Inst items={parkedBoxes} cast receive roughness={0.5} />
      <Inst items={parkedWheels} geometry={WHEEL} cast />
      <Inst items={meters} cast />
      {allSignPosts.map((post) => (
        <SignPostMesh key={post.id} post={post} />
      ))}
      <StreetNames />
      <ShopSigns />
    </>
  );
});

// --- The driver's car ------------------------------------------------------

const CAR = vehicle(0, 0, 0, '#2f6fe0');
// HTML placed in the scene is attached here. The layer exists before the canvas
// content mounts, so the dashboard phone shows up even when the page opens in the driver's view.
const htmlLayer = createRef<HTMLDivElement>();
// Phone on the dashboard: wider than a real phone so it reads on camera.
const DASH_PHONE_W = 0.172;
const DASH_PHONE_H = (DASH_PHONE_W * 844) / 390;

function DashboardPhone({ live }: { live: boolean }) {
  return (
    <group position={[0.66, 1.03, 0.03]} rotation={[-0.33, -2.09, 0, 'YXZ']}>
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[DASH_PHONE_W + 0.02, DASH_PHONE_H + 0.02, 0.018]} />
        <meshStandardMaterial color="#0d1016" roughness={0.4} />
      </mesh>
      {/* Mount arm */}
      <mesh position={[0, -DASH_PHONE_H / 2 - 0.03, -0.05]}>
        <boxGeometry args={[0.03, 0.1, 0.08]} />
        <meshStandardMaterial color="#1a1d23" />
      </mesh>
      {live ? (
        // The same app, driven by the same store, as real HTML placed in the scene.
        <Html transform center portal={htmlLayer as React.RefObject<HTMLElement>} distanceFactor={(DASH_PHONE_W * 400) / 390} zIndexRange={[12, 6]} className="dash-phone">
          <PhoneApp />
        </Html>
      ) : (
        <mesh position={[0, 0, 0.001]}>
          <planeGeometry args={[DASH_PHONE_W, DASH_PHONE_H]} />
          <meshBasicMaterial color="#dfe6ee" toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

function Interior() {
  return (
    <group>
      {/* Dashboard */}
      <mesh position={[1.02, 0.93, 0]}>
        <boxGeometry args={[0.66, 0.2, 1.66]} />
        <meshStandardMaterial color="#262b33" roughness={0.85} />
      </mesh>
      {/* Steering wheel, kept low so the road and the phone stay in view */}
      <group position={[0.6, 0.9, -0.38]} rotation={[0, Math.PI / 2, 0]}>
        <mesh rotation={[0.35, 0, 0]}>
          <torusGeometry args={[0.17, 0.02, 10, 28]} />
          <meshStandardMaterial color="#14161b" roughness={0.6} />
        </mesh>
        <mesh rotation={[0.35, 0, 0]}>
          <boxGeometry args={[0.32, 0.045, 0.03]} />
          <meshStandardMaterial color="#14161b" />
        </mesh>
      </group>
      {/* Windshield pillars and header */}
      {[-0.88, 0.88].map((z) => (
        <mesh key={z} position={[1.12, 1.36, z]} rotation={[0, 0, 0.78]}>
          <boxGeometry args={[0.06, 0.9, 0.06]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
      ))}
      <mesh position={[0.8, 1.7, 0]}>
        <boxGeometry args={[0.16, 0.05, 1.8]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
    </group>
  );
}

function Walker() {
  return (
    <group>
      <mesh position={[0, 1.02, 0]} castShadow>
        <capsuleGeometry args={[0.24, 0.52, 4, 10]} />
        <meshStandardMaterial color="#f08a3c" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.66, 0]} castShadow>
        <sphereGeometry args={[0.19, 14, 12]} />
        <meshStandardMaterial color="#e9c4a0" roughness={0.8} />
      </mesh>
      {[-0.12, 0.12].map((z) => (
        <mesh key={z} position={[0, 0.34, z]} castShadow>
          <boxGeometry args={[0.2, 0.68, 0.18]} />
          <meshStandardMaterial color="#2d3a4f" />
        </mesh>
      ))}
    </group>
  );
}

// --- Overview markers ------------------------------------------------------

const PIN_BLUE = '#1b5fd9';
const PIN_DARK = '#1b2330';
// Pins keep the same size on screen however far the overview camera is.
const PIN_SCALE: V3 = [0.062, 0.08, 1];
const PIN_SCALE_SMALL: V3 = [0.045, 0.058, 1];

function Pin({ kind, color, small = false }: { kind: 'car' | 'walker'; color: string; small?: boolean }) {
  const tex = useMemo(() => pinTexture(kind, color), [kind, color]);
  return (
    <sprite scale={small ? PIN_SCALE_SMALL : PIN_SCALE} center={[0.5, 0]} renderOrder={small ? 20 : 21}>
      <spriteMaterial map={tex} sizeAttenuation={false} depthTest={false} depthWrite={false} toneMapped={false} fog={false} transparent />
    </sprite>
  );
}

// --- Actors, camera and light ----------------------------------------------

const DOWNTOWN = new Vector3(52, 0, -52);
const REDUCED_MOTION = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const T0 = at(WED, 16, 23);
const T1 = at(WED, 19, 0);
const SUN_EARLY = new Color('#ffe3b3');
const SUN_LATE = new Color('#ffb56b');

function Actors() {
  const carRef = useRef<Group>(null);
  const walkerRef = useRef<Group>(null);
  const carPinRef = useRef<Group>(null);
  const walkerPinRef = useRef<Group>(null);
  const ringRef = useRef<Mesh>(null);
  const sunRef = useRef<DirectionalLight>(null);
  const sunTarget = useMemo(() => new Object3D(), []);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const scene = useThree((s) => s.scene);

  const cameraMode = useSim((s) => s.camera);
  const onFoot = useSim((s) => s.walker !== null);
  const driverView = cameraMode === 'driver' && !onFoot;

  const state = useRef({
    carHeading: 0,
    walkHeading: 0,
    pos: new Vector3(),
    look: new Vector3(),
    ready: false,
    lastFocus: new Vector3(),
    lastMode: '',
    shadowSpan: 0,
    walkTime: 0,
    pulse: 0,
  });

  useLayoutEffect(() => {
    scene.background = skyTexture();
    scene.fog = new Fog('#f3dcbc', 90, 520);
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  useFrame((_, rawDt) => {
    const dt = Math.min(0.05, rawDt);
    const s = useSim.getState();
    const st = state.current;
    const car = s.car;

    // Car
    const jumped = !st.ready || Math.hypot(car.x - st.lastFocus.x, -car.y - st.lastFocus.z) > 60;
    st.carHeading = jumped ? car.heading : st.carHeading + angleDelta(st.carHeading, car.heading) * (1 - Math.exp(-dt * 10));
    const carGroup = carRef.current;
    if (carGroup) {
      carGroup.position.set(car.x, 0, -car.y);
      carGroup.rotation.y = st.carHeading;
    }

    // Walker
    const walker = s.walker;
    const walkerGroup = walkerRef.current;
    if (walkerGroup) {
      walkerGroup.visible = !!walker;
      if (walker) {
        const moving = s.motion?.kind === 'walk' || s.motion?.kind === 'walkBack';
        st.walkHeading = jumped ? walker.heading : st.walkHeading + angleDelta(st.walkHeading, walker.heading) * (1 - Math.exp(-dt * 8));
        st.walkTime += moving ? dt : 0;
        walkerGroup.position.set(walker.x, 0.16 + (moving && !REDUCED_MOTION ? Math.abs(Math.sin(st.walkTime * 9)) * 0.07 : 0), -walker.y);
        walkerGroup.rotation.y = st.walkHeading;
      }
    }

    // Overview markers: a pin above whoever is moving, and a ring on the ground under them.
    const mode = s.camera;
    const overview = mode === 'overview';
    const carPin = carPinRef.current;
    const walkerPin = walkerPinRef.current;
    const ring = ringRef.current;
    if (carPin) {
      carPin.visible = overview;
      carPin.position.set(car.x, 2.4, -car.y);
    }
    if (walkerPin) {
      walkerPin.visible = overview && !!walker;
      if (walker) walkerPin.position.set(walker.x, 2.6, -walker.y);
    }
    if (ring) {
      const on = walker ?? car;
      ring.visible = overview;
      st.pulse += dt;
      const beat = REDUCED_MOTION ? 1 : 1 + 0.16 * Math.sin(st.pulse * 3.2);
      // The home overview is much closer than the downtown one, so the ring is smaller there.
      const size = (on.y > -150 ? 1 : 0.42) * beat;
      ring.position.set(on.x, 0.5, -on.y);
      ring.scale.set(size, size, size);
    }

    // Camera
    const focus = walker ?? car;
    const heading = walker ? st.walkHeading : st.carHeading;
    const fx = focus.x;
    const fz = -focus.y;
    const dx = Math.cos(heading);
    const dz = -Math.sin(heading);
    const rx = Math.sin(heading);
    const rz = Math.cos(heading);
    const wantPos = new Vector3();
    const wantLook = new Vector3();
    let fov = 46;
    let rigid = false;
    let fogNear = 90;
    let fogFar = 520;
    const inTown = focus.y > -150;

    if (mode === 'overview') {
      if (inTown) {
        wantPos.set(DOWNTOWN.x, 176, DOWNTOWN.z + 196);
        wantLook.copy(DOWNTOWN).add(new Vector3(0, 0, 6));
        fov = 40;
        fogNear = 380;
        fogFar = 1200;
      } else {
        wantPos.set(fx + 26, 44, fz + 54);
        wantLook.set(fx, 0, fz - 4);
        fogNear = 140;
        fogFar = 620;
      }
    } else if (walker) {
      const back = mode === 'driver' ? 4.2 : 7;
      const up = mode === 'driver' ? 2.5 : 3.8;
      wantPos.set(fx - dx * back, up, fz - dz * back);
      wantLook.set(fx + dx * 5, 1.4, fz + dz * 5);
    } else if (mode === 'driver') {
      // Driver's seat, looking down the road with the dashboard phone in frame.
      wantPos.set(fx + rx * -0.36, 1.3, fz + rz * -0.36);
      wantLook.set(fx + dx * 1.94 + rx * 0.12, 0.95, fz + dz * 1.94 + rz * 0.12);
      fov = 56;
      rigid = true;
    } else if (s.atHome && s.phase === 'plan') {
      // Before the trip: the house, the driveway and the car in one frame.
      wantPos.set(fx + 13, 5.2, fz + 12.5);
      wantLook.set(fx - 5, 1.6, fz - 5);
    } else {
      wantPos.set(fx - dx * 10.5 - rx * 1.6, 5.6, fz - dz * 10.5 - rz * 1.6);
      wantLook.set(fx + dx * 8 + rx * 1.2, 1.2, fz + dz * 8 + rz * 1.2);
    }

    const snap = jumped || rigid || REDUCED_MOTION || st.lastMode !== mode;
    const k = snap ? 1 : 1 - Math.exp(-dt * 4.5);
    st.pos.lerp(wantPos, k);
    st.look.lerp(wantLook, k);
    camera.position.copy(st.pos);
    camera.lookAt(st.look);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = snap ? fov : camera.fov + (fov - camera.fov) * k;
      camera.updateProjectionMatrix();
    }
    const fog = scene.fog as Fog | null;
    if (fog) {
      fog.near = fogNear;
      fog.far = fogFar;
    }

    // Late-afternoon sun, lower and warmer as the clock runs on.
    const sun = sunRef.current;
    if (sun) {
      const late = Math.max(0, Math.min(1, (s.clock - T0) / (T1 - T0)));
      const wide = mode === 'overview' && inTown;
      const cx = wide ? DOWNTOWN.x : fx;
      const cz = wide ? DOWNTOWN.z : fz;
      sunTarget.position.set(cx, 0, cz);
      sun.position.set(cx - 120, 95 - late * 45, cz + 60);
      sun.color.copy(SUN_EARLY).lerp(SUN_LATE, late);
      sun.intensity = 2.6 - late * 0.7;
      const span = wide ? 210 : 75;
      if (st.shadowSpan !== span) {
        st.shadowSpan = span;
        const cam = sun.shadow.camera;
        cam.left = -span;
        cam.right = span;
        cam.top = span;
        cam.bottom = -span;
        cam.updateProjectionMatrix();
      }
    }

    st.lastFocus.set(car.x, 0, -car.y);
    st.lastMode = mode;
    st.ready = true;
  }, -1);

  return (
    <>
      <hemisphereLight args={['#fff1d8', '#8c9a78', 1.15]} />
      <directionalLight
        ref={sunRef}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-near={1}
        shadow-camera-far={420}
        target={sunTarget}
      />
      <primitive object={sunTarget} />

      <group ref={carRef}>
        <Inst items={CAR.boxes} cast receive roughness={0.45} />
        <Inst items={CAR.wheels} geometry={WHEEL} cast />
        <Inst items={CAR.upper} cast roughness={0.45} visible={!driverView} />
        {driverView && <Interior />}
        <DashboardPhone live={driverView} />
      </group>
      <group ref={walkerRef} visible={false}>
        <Walker />
      </group>

      {/* Markers for the overview camera. The car's pin steps back once the driver is on foot. */}
      <group ref={carPinRef} visible={false}>
        <Pin kind="car" color={onFoot ? PIN_DARK : PIN_BLUE} small={onFoot} />
      </group>
      <group ref={walkerPinRef} visible={false}>
        <Pin kind="walker" color={PIN_BLUE} />
      </group>
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} visible={false} renderOrder={19}>
        <ringGeometry args={[6.2, 8, 40]} />
        <meshBasicMaterial color={PIN_BLUE} transparent opacity={0.9} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
    </>
  );
}

function FastBadge() {
  const fast = useSim((s) => s.fast);
  if (!fast) return null;
  return (
    <div className="scene-badge" role="status">
      Fast-forward <b aria-hidden="true">▸▸</b>
    </div>
  );
}

export default function Scene() {
  return (
    <>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 46, near: 0.08, far: 2400, position: [0, 30, 60] }}
        gl={{ antialias: true }}
        aria-label="3D scene of the trip. The phone app beside it shows the same state."
        role="img"
      >
        <World />
        <Actors />
      </Canvas>
      <div ref={htmlLayer} className="scene-html" />
      <FastBadge />
    </>
  );
}
