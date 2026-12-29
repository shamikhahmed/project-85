/** The stage: body, kit, light. One canvas, one movement at a time. */
import {
  ACESFilmicToneMapping, AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector3, WebGLRenderer,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import rest from './rest.json';
import { MOVES3D, type Move3D, type Move3DId, type Muscle } from './poses';
import { backBar, moment, type Solved } from './rig';
import { shapeBody, type BodyMesh, type Figure } from './shape';

export interface Look {
  skin: string;
  skinDark: string;
  shorts: string;
  heat: string;
  pad: string;
  steel: string;
  dark: boolean;
}
export const LOOKS: Record<'dark' | 'light', Look> = {
  dark: { skin: '#6d777d', skinDark: '#2c3338', shorts: '#15191d', heat: '#9fdc2e', pad: '#23292e', steel: '#7d878d', dark: true },
  light: { skin: '#a9b2b4', skinDark: '#6c7679', shorts: '#20262a', heat: '#7fc31c', pad: '#3a4247', steel: '#8f999e', dark: false },
};

let body: Promise<ArrayBuffer> | null = null;
/** The 200 KB body, fetched once. */
export const loadBody = () =>
  (body ??= fetch(`${import.meta.env.BASE_URL}body.bin`).then((r) => {
    if (!r.ok) throw new Error('No body');
    return r.arrayBuffer();
  }).catch((e) => {
    body = null;
    throw e;
  }));

function bodyGeometry(buf: ArrayBuffer) {
  const n = rest.n;
  const m = rest.muscles.length;
  let o = 0;
  const q = new Int16Array(buf, o, n * 3);
  o = Math.ceil((n * 6) / 4) * 4;
  const joints = new Uint8Array(buf, o, n * 4);
  o += n * 4;
  const weights = new Uint8Array(buf, o, n * 4);
  o += n * 4;
  const masks = new Uint8Array(buf, o, n * m);
  o += n * m;
  const shorts = new Uint8Array(buf, o, n);
  o += n;
  const hollow = new Uint8Array(buf, o, n);
  o += n;
  if (o % 2) o++;
  const index = new Uint16Array(buf, o, rest.tris * 3);
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = q[i] / 16000;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('joints', new BufferAttribute(joints, 4));
  g.setAttribute('weights', new BufferAttribute(weights, 4, true));
  g.setAttribute('heat', new BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('shorts', new BufferAttribute(shorts, 1, true));
  g.setAttribute('hollow', new BufferAttribute(hollow, 1, true));
  g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  const mesh: BodyMesh = { base: pos.slice(), joints, weights, index };
  return { g, masks, n, mesh };
}

export interface Stage {
  setMove: (id: Move3DId, on?: Partial<Record<Muscle, number>>) => void;
  /** 0 = start of the rep, 1 = end */
  draw: (k: number, phase?: number) => void;
  resize: (w: number, h: number, dpr: number) => void;
  turn: (dx: number, dy: number) => void;
  /** Bend the body to his measurements */
  setFigure: (f: Figure) => void;
  setLook: (l: Look) => void;
  dispose: () => void;
}

export async function createStage(canvas: HTMLCanvasElement, look: Look): Promise<Stage> {
  const data = bodyGeometry(await loadBody());
  const gl = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: false });
  gl.outputColorSpace = SRGBColorSpace;
  gl.toneMapping = ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.12;
  const scene = new Scene();
  const cam = new PerspectiveCamera(30, 1, 0.1, 30);

  scene.add(new AmbientLight(0xffffff, 0.16));
  scene.add(new HemisphereLight(0xdfe9ff, 0x14171a, 0.55));
  const key = new DirectionalLight(0xfff4e2, 3.1);
  const rim = new DirectionalLight(0xbfd6ff, 3.6);
  const fill = new DirectionalLight(0xdfe8ff, 0.45);
  // Lights ride with the camera, so every angle is lit like a studio photo.
  const rigLights = new Group();
  key.position.set(-2.4, 2.7, 1.3);
  rim.position.set(2.4, 1.9, -2.6);
  fill.position.set(2.2, 0.4, 2);
  for (const l of [key, rim, fill]) {
    rigLights.add(l, l.target);
  }
  scene.add(rigLights);

  const bones = Array.from({ length: rest.bones.length }, () => new Matrix4());
  const flat = new Float32Array(rest.bones.length * 16);
  const u = { bones: { value: flat }, skinDark: { value: new Color() }, shortsC: { value: new Color() }, heatC: { value: new Color() }, pulse: { value: 1 }, soft: { value: 0 } };
  const skin = new MeshStandardMaterial({ roughness: 0.52, metalness: 0.08 });
  skin.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 joints; attribute vec4 weights; attribute float heat; attribute float shorts; attribute float hollow;
        uniform mat4 bones[${rest.bones.length}]; varying float vHeat; varying float vShorts; varying float vHol;
        mat4 skinM() { return bones[int(joints.x)]*weights.x + bones[int(joints.y)]*weights.y + bones[int(joints.z)]*weights.z + bones[int(joints.w)]*weights.w; }`)
      .replace('#include <beginnormal_vertex>', 'mat4 sk = skinM(); vec3 objectNormal = normalize(mat3(sk) * normal); vHeat = heat; vShorts = shorts; vHol = hollow;')
      .replace('#include <begin_vertex>', 'vec3 transformed = (sk * vec4(position + normal * shorts * 0.006, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHeat; varying float vShorts; varying float vHol; uniform vec3 skinDark; uniform vec3 shortsC; uniform vec3 heatC; uniform float pulse; uniform float soft;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float sho = smoothstep(0.45, 0.55, vShorts);
        float hot = smoothstep(0.12, 0.62, vHeat) * (0.45 + 0.55 * min(1.0, vHeat * 1.15)) * (1.0 - sho * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, shortsC, sho);
        diffuseColor.rgb = mix(diffuseColor.rgb, heatC, hot * 0.94);
        float hol = (vHol - 0.5) * 2.0 * (1.0 - sho * 0.7) * (1.0 - 0.75 * soft);
        diffuseColor.rgb *= 1.0 - 0.62 * smoothstep(0.04, 0.75, hol) + 0.22 * smoothstep(0.05, 0.8, -hol);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, 0.85, sho), 0.42, hot);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float edge = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 3.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, skinDark, edge * 0.35 * (1.0 - hot));
        totalEmissiveRadiance += heatC * hot * (0.10 + 0.16 * pulse);`);
  };
  const man = new Mesh(data.g, skin);
  man.frustumCulled = false;
  scene.add(man);

  const padM = new MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 });
  const steelM = new MeshStandardMaterial({ roughness: 0.35, metalness: 0.75 });
  const ironM = new MeshStandardMaterial({ color: '#2b3136', roughness: 0.5, metalness: 0.5 });
  const cableM = new MeshStandardMaterial({ color: '#9aa4aa', roughness: 0.5, metalness: 0.4 });

  // Soft contact shadow
  const sc = document.createElement('canvas');
  sc.width = sc.height = 128;
  const c2 = sc.getContext('2d')!;
  const gr = c2.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(0,0,0,.62)');
  gr.addColorStop(0.5, 'rgba(0,0,0,.26)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  c2.fillStyle = gr;
  c2.fillRect(0, 0, 128, 128);
  const shadowT = new CanvasTexture(sc);
  const shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shadowT, transparent: true, depthWrite: false, side: DoubleSide }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.002;
  scene.add(shadow);

  const frame = new Group();
  const gear = new Group();
  scene.add(frame, gear);
  let held: Mesh[][] = [];
  let bar: Group | null = null;
  let cables: Mesh[] = [];
  let ride: Mesh[] = [];
  let levers: Mesh[] = [];
  let move: Move3D = MOVES3D.benchPress;
  let yaw = 0;
  let pitch = 0;
  let aspect = 1;

  const box = (s: readonly number[], m: MeshStandardMaterial) => new Mesh(new RoundedBoxGeometry(s[0], s[1], s[2], 3, Math.min(0.022, Math.min(...s) * 0.42)), m);
  const rod = (len: number, r: number, m: MeshStandardMaterial, seg = 20) => new Mesh(new CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2), m);
  const plate = (r: number, w: number, x: number) => {
    const p = new Group();
    const d = rod(w, r, ironM, 40);
    const e = new Mesh(new TorusGeometry(r - 0.006, 0.008, 8, 40).rotateY(Math.PI / 2), steelM);
    e.position.x = Math.sign(x) * w * 0.5;
    p.add(d, e);
    p.position.x = x;
    return p;
  };
  const clear = (g: Group) => {
    g.traverse((o) => o instanceof Mesh && o.geometry.dispose());
    g.clear();
  };

  function dumbbell() {
    const g = new Group();
    g.add(rod(0.15, 0.015, steelM));
    for (const s of [-1, 1]) {
      const h = new Mesh(new CylinderGeometry(0.062, 0.062, 0.075, 8).rotateZ(Math.PI / 2), ironM);
      h.position.x = s * 0.098;
      const cap = rod(0.004, 0.036, steelM);
      cap.position.x = s * 0.137;
      g.add(h, cap);
    }
    return g;
  }

  function setMove(id: Move3DId, on?: Partial<Record<Muscle, number>>) {
    move = MOVES3D[id];
    yaw = 0;
    pitch = 0;
    clear(frame);
    clear(gear);
    held = [];
    cables = [];
    ride = [];
    levers = [];
    bar = null;
    for (const p of move.frame ?? []) {
      const m = p.round ? rod(p.size[0], p.size[1] / 2, steelM) : box(p.size, p.kind === 'pad' ? padM : steelM);
      m.position.set(...p.at);
      m.rotation.x = ((p.tilt ?? 0) * Math.PI) / 180;
      frame.add(m);
    }
    const g = move.gear;
    if (g) {
      if (g.kind === 'barbell' || g.kind === 'bar' || g.kind === 'ez') {
        bar = new Group();
        const long = g.kind === 'barbell' ? 1.75 : g.kind === 'ez' ? 1.05 : 0.95;
        bar.add(rod(long, g.kind === 'bar' ? 0.014 : 0.0145, steelM));
        const r = g.plate ?? 0;
        if (r) for (const s of [-1, 1]) bar.add(plate(r, 0.045, s * (long / 2 - 0.2)), ...(g.kind === 'barbell' ? [plate(r * 0.72, 0.03, s * (long / 2 - 0.15))] : []));
        gear.add(bar);
      } else {
        const hands = g.kind === 'one' || g.kind === 'racket' ? 1 : 2;
        for (let i = 0; i < hands; i++) {
          const h = new Group();
          if (g.kind === 'dumbbells' || g.kind === 'one') h.add(dumbbell());
          else if (g.kind === 'racket') {
            const shaft = rod(0.62, 0.011, steelM);
            shaft.position.x = 0.2;
            const head = new Mesh(new TorusGeometry(0.105, 0.008, 8, 36).scale(1.3, 1, 1), cableM);
            head.position.x = 0.62;
            h.add(shaft, head);
            for (let k = -3; k <= 3; k++) {
              const a = rod(0.24 * Math.sqrt(1 - (k / 4) ** 2), 0.0012, steelM, 5);
              a.position.set(0.62, k * 0.026, 0);
              h.add(a);
            }
          } else {
            h.add(rod(g.kind === 'rope' ? 0.17 : 0.13, g.kind === 'rope' ? 0.017 : 0.015, g.kind === 'rope' ? cableM : padM));
            if (g.kind === 'rope') {
              const b = new Mesh(new SphereGeometry(0.026, 14, 10), padM);
              b.position.x = -0.09;
              h.add(b);
            }
          }
          gear.add(h);
          held.push([h as unknown as Mesh]);
        }
      }
      if (g.cable) {
        const n = g.kind === 'bar' ? 1 : g.single || id === 'cableLateral' || id === 'twist' ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const m = new Mesh(new CylinderGeometry(0.0045, 0.0045, 1, 6).rotateX(Math.PI / 2), cableM);
          cables.push(m);
          gear.add(m);
        }
        for (const s of g.each ? [1, -1] : [1]) {
          const w = new Mesh(new TorusGeometry(0.045, 0.014, 10, 24).rotateY(Math.PI / 2), steelM);
          w.position.set(g.cable[0] * s, g.cable[1], g.cable[2]);
          gear.add(w);
        }
      }
    }
    if (g?.lever) for (let i = 0; i < 2; i++) {
      const m = new Mesh(new CylinderGeometry(0.017, 0.017, 1, 12).rotateX(Math.PI / 2), steelM);
      levers.push(m);
      gear.add(m);
    }
    if (move.ride === 'plate') ride = [box([0.62, 0.5, 0.05], ironM)];
    else if (move.ride === 'kneePad') ride = [box([0.44, 0.08, 0.36], padM)];
    else if (move.ride === 'sled') ride = [box([0.62, 0.05, 0.52], ironM)];
    else if (move.ride === 'backPad') ride = [box([0.34, 0.86, 0.07], padM)];
    else if (move.ride) ride = [rod(0.42, 0.05, padM, 24)];
    for (const r of ride) gear.add(r);

    const lit = on ?? move.on;
    const heat = data.g.getAttribute('heat') as BufferAttribute;
    const arr = heat.array as Float32Array;
    arr.fill(0);
    rest.muscles.forEach((name, i) => {
      const w = lit[name as Muscle];
      if (!w) return;
      for (let v = 0; v < data.n; v++) arr[v] = Math.max(arr[v], (data.masks[i * data.n + v] / 255) * w);
    });
    heat.needsUpdate = true;
  }

  const X = new Vector3(1, 0, 0);
  const place = (o: { position: Vector3; quaternion: Quaternion }, p: Vector3, dir: Vector3) => {
    o.position.copy(p);
    o.quaternion.setFromUnitVectors(X, dir.clone().normalize());
  };
  const string = (m: Mesh, from: Vector3, to: Vector3) => {
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.scale.set(1, 1, from.distanceTo(to));
    m.lookAt(to);
  };

  function gearTo(s: Solved) {
    const g = move.gear;
    const [L, Rt] = s.grips;
    if (bar) {
      if (move.back) {
        bar.position.copy(backBar(s));
      } else bar.position.copy(L.p).add(Rt.p).multiplyScalar(0.5);
    }
    if (g?.kind === 'one') {
      const p = L.p.clone().add(Rt.p).multiplyScalar(0.5);
      const up = s.grips[0].palm.clone().add(s.grips[1].palm);
      if (up.lengthSq() < 0.05) up.set(0, 1, 0);
      const down = new Vector3(0, -1, 0).lerp(new Vector3(0, -0.2, -1), 0.0);
      place(held[0][0], p.addScaledVector(down, 0.085), new Vector3(0, 1, 0.12));
    } else if (g?.kind === 'racket') place(held[0][0], Rt.p, Rt.dir);
    else held.forEach((h, i) => place(h[0], s.grips[i].p, s.grips[i].dir));
    if (g?.lever) {
      const p = new Vector3(...g.lever);
      levers.forEach((m, i) => string(m, i ? new Vector3(-p.x, p.y, p.z) : p, s.grips[i].p.clone().addScaledVector(s.grips[i].dir, -0.075)));
    }
    if (g?.cable) {
      const c = new Vector3(...g.cable);
      cables.forEach((m, i) => {
        const grip = s.grips[i];
        const to = g.kind === 'bar' ? L.p.clone().add(Rt.p).multiplyScalar(0.5) : g.kind === 'rope' ? grip.p.clone().addScaledVector(grip.dir, 0.085) : grip.p;
        string(m, g.each && i ? new Vector3(-c.x, c.y, c.z) : c, to);
      });
    }
    if (move.ride === 'plate') {
      const f = s.feet[0].clone().add(s.feet[1]).multiplyScalar(0.5);
      ride[0].position.set(0, f.y + 0.08, f.z + 0.12);
    } else if (move.ride === 'kneePad') {
      const k = s.shins[0].clone().add(s.shins[1]).multiplyScalar(0.5);
      ride[0].position.set(0, k.y - 0.1, k.z - 0.08);
    } else if (move.ride === 'sled') {
      const f = s.feet[0].clone().add(s.feet[1]).multiplyScalar(0.5);
      const n = new Vector3(0, Math.sin((42 * Math.PI) / 180), Math.cos((42 * Math.PI) / 180));
      ride[0].position.copy(f).addScaledVector(n, 0.115);
      ride[0].quaternion.setFromUnitVectors(new Vector3(0, 1, 0), n);
    } else if (move.ride === 'backPad') {
      ride[0].quaternion.copy(s.chestQ);
      ride[0].position.copy(s.chest).add(new Vector3(0, -0.08, -0.17).applyQuaternion(s.chestQ));
    } else if (move.ride) {
      const k = s.shins[0].clone().add(s.shins[1]).multiplyScalar(0.5);
      const a = s.feet[0].clone().add(s.feet[1]).multiplyScalar(0.5);
      const d = a.clone().sub(k).normalize();
      const front = new Vector3().crossVectors(X, d).normalize().multiplyScalar(move.ride === 'shinPad' ? -1 : 1);
      ride[0].position.copy(k.lerp(a, 0.84)).addScaledVector(front, move.ride === 'shinPad' ? 0.095 : 0.1);
    }
  }

  function draw(k: number, phase = k) {
    const { pose, s } = moment(move, k);
    s.bones.forEach((m, i) => {
      bones[i] = m;
      m.toArray(flat, i * 16);
    });
    u.pulse.value = phase;
    gearTo(s);
    const low = s.feet.reduce((t, f) => t.add(f), new Vector3()).multiplyScalar(0.5);
    const lying = Math.abs(pose.lean ?? 0) > 60;
    const onSide = Math.abs(pose.roll ?? 0) > 40;
    shadow.position.set(onSide ? (low.x + s.head.x) / 2 : (low.x + pose.hip[0]) / 2, 0.003, lying ? (low.z + s.head.z) / 2 : (low.z + pose.hip[2]) / 2);
    shadow.scale.set(onSide ? 2.3 : lying ? 1.0 : 1.15, lying ? 2.3 : 1.25, 1);

    const c = move.cam;
    const ya = ((c.yaw + yaw) * Math.PI) / 180;
    const pa = ((Math.max(-8, Math.min(70, (c.pitch ?? 8) + pitch))) * Math.PI) / 180;
    const look = new Vector3(...(c.look ?? [0, 0.95, 0]));
    // A tall frame needs more distance to keep the width in.
    const dist = (c.dist ?? 3) * 1.27 * Math.max(1, 1.0 / aspect);
    cam.position.set(look.x + Math.sin(ya) * Math.cos(pa) * dist, look.y + Math.sin(pa) * dist, look.z + Math.cos(ya) * Math.cos(pa) * dist);
    cam.lookAt(look);
    rigLights.position.copy(look);
    rigLights.rotation.y = ya;
    gl.render(scene, cam);
  }

  function setFigure(f: Figure) {
    const r = shapeBody(data.mesh, f);
    const at = data.g.getAttribute('position') as BufferAttribute;
    (at.array as Float32Array).set(r.pos);
    at.needsUpdate = true;
    data.g.computeVertexNormals();
    u.soft.value = r.soft;
  }

  function setLook(l: Look) {
    skin.color.set(l.skin);
    u.skinDark.value.set(l.skinDark);
    u.shortsC.value.set(l.shorts);
    u.heatC.value.set(l.heat);
    padM.color.set(l.pad);
    steelM.color.set(l.steel);
    (shadow.material as MeshBasicMaterial).opacity = l.dark ? 0.9 : 0.45;
  }
  setLook(look);
  setMove('benchPress');
  void BoxGeometry;
  return {
    setMove,
    setFigure,
    draw,
    setLook,
    turn: (dx, dy) => {
      yaw -= dx * 0.45;
      pitch = Math.max(-20, Math.min(60, pitch + dy * 0.3));
    },
    resize: (w, h, dpr) => {
      aspect = w / h;
      cam.aspect = aspect;
      cam.updateProjectionMatrix();
      gl.setPixelRatio(dpr);
      gl.setSize(w, h, false);
    },
    dispose: () => {
      clear(frame);
      clear(gear);
      data.g.dispose();
      shadowT.dispose();
      for (const m of [skin, padM, steelM, ironM, cableM]) m.dispose();
      gl.dispose();
      gl.forceContextLoss();
    },
  };
}
