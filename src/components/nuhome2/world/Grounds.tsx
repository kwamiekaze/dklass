import { useContext, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { NightCtx, rng } from './theme';

/** True on any concrete or stone surface, grown by `margin` so leaning blades never overhang it. */
export function paved(x: number, z: number, margin = 0) {
  if (Math.abs(x) < 34.6 + margin && z > -15.4 - margin && z < 14.7 + margin) return true;   // lot, terrace, islands
  if (Math.abs(x) < 25 + margin && z < -14 + margin && z > -30) return true;                // plinth and building
  if (Math.abs(x) < 34.6 + margin && z < -26 + margin && z > -54.2 - margin) return true;   // the back lot
  if (Math.abs(Math.abs(x) - 31.7) < 2.9 + margin && z < -14.5 + margin && z > -26.5 - margin) return true;   // the two roads that lead to it
  if (z > 14.4 - margin && z < 35.2 + margin) return true;                                  // sidewalks and street
  if (Math.abs(x) < 6 + margin && z > 14) return true;                                       // the avenue
  return false;
}

/** A mown lawn seen close: soft mower stripes, tens of thousands of painted blades in many greens, clover, the odd daisy and worn patch. */
export function lawnTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!; const r = rng(31);
  for (let i = 0; i < 16; i++) { const gr = g.createLinearGradient(0, i * 64, 0, i * 64 + 64); const a = i % 2 ? ['#55833f', '#5f8d47'] : ['#6c9c52', '#63934b']; gr.addColorStop(0, a[0]!); gr.addColorStop(.5, a[1]!); gr.addColorStop(1, a[0]!); g.fillStyle = gr; g.fillRect(0, i * 64, S, 64); }
  // drifts of lusher and drier turf (wrapped, so the tile never shows an edge)
  for (let i = 0; i < 46; i++) { const x = r() * S, y = r() * S, rad = 50 + r() * 120, dry = r() > .62; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad); gr.addColorStop(0, dry ? 'rgba(176,170,96,.16)' : 'rgba(40,96,40,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2); } }
  // the blades themselves: short strokes leaning with the mower, each its own green
  g.lineCap = 'round';
  for (let i = 0; i < 52000; i++) {
    const x = r() * S, y = r() * S, stripe = Math.floor(y / 64) % 2, len = 4 + r() * 9, lean = (stripe ? -1 : 1) * (.5 + r() * 1.2) + (r() - .5), v = r();
    g.strokeStyle = v > .9 ? `rgba(188,214,112,${.35 + r() * .3})` : v > .5 ? `rgba(${92 + r() * 50},${150 + r() * 50},${62 + r() * 30},${.3 + r() * .3})` : `rgba(${28 + r() * 26},${70 + r() * 34},${30 + r() * 18},${.3 + r() * .3})`;
    g.lineWidth = .8 + r() * 1.1; g.beginPath(); g.moveTo(x, y); g.lineTo(x + lean * 2, y - len); g.stroke();
  }
  // clover and a few daisies
  for (let i = 0; i < 260; i++) { const x = r() * S, y = r() * S; g.fillStyle = `rgba(${46 + r() * 20},${112 + r() * 30},${52 + r() * 16},.7)`; for (let k = 0; k < 3; k++) { const a = k * 2.094 + r(); g.beginPath(); g.arc(x + Math.cos(a) * 2.6, y + Math.sin(a) * 2.6, 2.3, 0, 7); g.fill(); } }
  for (let i = 0; i < 70; i++) { const x = r() * S, y = r() * S; g.fillStyle = 'rgba(255,255,248,.9)'; for (let k = 0; k < 6; k++) { const a = k * 1.047; g.beginPath(); g.arc(x + Math.cos(a) * 2.2, y + Math.sin(a) * 2.2, 1.3, 0, 7); g.fill(); } g.fillStyle = '#f2c232'; g.beginPath(); g.arc(x, y, 1.3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}

/** Thousands of swaying blades in one draw call. */
export function Grass({ count }: { count: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const time = useMemo(() => ({ value: 0 }), []);
  const geo = useMemo(() => {
    // a tuft: three blades fanned from one root, each tapering and arching over under its own weight, dark at the root and sunlit at the tip
    const v: number[] = [], col: number[] = [], idx: number[] = [], w = .024;
    [[0, 1, 0], [2.2, .78, .5], [4.3, .88, -.4]].forEach(([yaw, hh, tint], b) => {
      const c0 = Math.cos(yaw!), s0 = Math.sin(yaw!), base = b * 7, lean = b ? .22 : .08;
      [0, .34, .68].forEach(h => { const ww = w * (1 - h * .55), bend = h * h * lean; [-1, 1].forEach(sd => { v.push((sd * ww) * c0 + bend * s0 + (b ? s0 * .03 : 0), h * hh!, -(sd * ww) * s0 + bend * c0 + (b ? c0 * .03 : 0)); const a = .3 + h * .7; col.push(.15 * a + .04 + tint! * .03 * h, .33 * a + .07, .09 * a + .03); }); });
      v.push(lean * s0 + (b ? s0 * .03 : 0), hh!, lean * c0 + (b ? c0 * .03 : 0)); col.push(.3 + tint! * .05, .46, .14);
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4, base + 3, base + 5, base + 4, base + 4, base + 5, base + 6);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }, []);
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .9 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = time;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 wp = vec3(instanceMatrix[3].x, 0.0, instanceMatrix[3].z);
        float sw = sin(uTime * 1.5 + wp.x * .4 + wp.z * .27) * .55 + sin(uTime * 2.4 + wp.z * .8 + wp.x * .2) * .25;
        transformed.x += sw * position.y * position.y * .55; transformed.z += sw * position.y * position.y * .25;`);
    };
    return m;
  }, [time]);
  useLayoutEffect(() => {
    const m = ref.current; if (!m) return; const r = rng(77); const d = new THREE.Object3D(); const c = new THREE.Color(); let n = 0;
    while (n < count) {
      const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 44, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
      if (paved(x, z, .9)) continue;
      d.position.set(x, 0, z); d.rotation.set((r() - .5) * .35, r() * Math.PI * 2, (r() - .5) * .35);
      const h = .38 + r() * .5; d.scale.set(1 + r() * .8, h, 1); d.updateMatrix(); m.setMatrixAt(n, d.matrix);
      c.setHSL(.24 + r() * .06, .5 + r() * .2, .78 + r() * .5); m.setColorAt(n, c); n++;
    }
    m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [count]);
  useFrame(({ clock }) => { time.value = clock.elapsedTime; });
  return <instancedMesh ref={ref} args={[geo, mat, count]} frustumCulled={false} receiveShadow />;
}

let leafTex: THREE.CanvasTexture | null = null;
/**
 * A soft canopy cluster on a transparent card, used for every tree and bush. The old card was hundreds of tiny leaves of wildly different
 * brightness with a dark vein on each: a salt-and-pepper pattern that turns into grain as soon as a leaf is smaller than a pixel. This one
 * is built as a body first (a solid, softly shaded disc), then fewer and larger leaves of nearly the same tone on top, ragged only at the
 * rim. At every distance the texture averages to a smooth, slightly mottled green instead of noise.
 */
function canopyTexture(seed: number, leaves: number, rim: number): THREE.CanvasTexture {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; const r = rng(seed);
  // the body: solid through the middle, fading out toward the edge so the cut-out outline is smooth
  const body = g.createRadialGradient(S / 2, S / 2, S * .06, S / 2, S / 2, S * .46);
  body.addColorStop(0, 'rgba(104,104,104,1)'); body.addColorStop(.62, 'rgba(100,100,100,1)'); body.addColorStop(.86, 'rgba(96,96,96,.6)'); body.addColorStop(1, 'rgba(92,92,92,0)');
  g.fillStyle = body; g.beginPath(); g.arc(S / 2, S / 2, S * .46, 0, Math.PI * 2); g.fill();
  // leaves: large and close in tone (98 to 140), no veins, a few more of them toward the rim to break up the outline
  for (let i = 0; i < leaves; i++) {
    const a = r() * Math.PI * 2, q = Math.pow(r(), .5) * S * .45, x = S / 2 + Math.cos(a) * q, y = S / 2 + Math.sin(a) * q * .92;
    const l = Math.floor(84 + r() * 40);
    g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
    g.fillStyle = `rgb(${l},${l},${l})`; g.beginPath(); g.ellipse(0, 0, 18 + r() * 14, 8 + r() * 6, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // soft clumps of light and shade across the body (broad, so they read as the crown's volume at any distance and never as grain)
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 9; i++) {
    const x = S * (.22 + r() * .56), y = S * (.22 + r() * .56), rad = S * (.12 + r() * .1), light = i % 2 === 0, gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, light ? 'rgba(170,170,170,.5)' : 'rgba(40,40,40,.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  g.globalCompositeOperation = 'source-over';
  // a gentle sunlit rim along the top, soft and low in contrast (it used to be a ring of near-white specks)
  for (let i = 0; i < rim; i++) {
    const a = -Math.PI * (.1 + r() * .8), q = S * (.28 + r() * .14), x = S / 2 + Math.cos(a) * q, y = S / 2 + Math.sin(a) * q * .9;
    const l = Math.floor(132 + r() * 32);
    g.save(); g.translate(x, y); g.rotate(r() * 6.28); g.fillStyle = `rgb(${l},${l},${l - 6})`; g.beginPath(); g.ellipse(0, 0, 17 + r() * 10, 7 + r() * 4, 0, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  return t;
}
/** A cluster of leaves on a transparent card, used for every tree and bush. */
export function leafCluster() {
  if (leafTex) return leafTex;
  return (leafTex = canopyTexture(123, 90, 26));
}

let cardGeo: THREE.BufferGeometry | null = null;
/** Two leaf cards crossed at right angles, one unit across: from any side it reads as a spray of leaves, never as a flat card. */
export function leafCard() {
  if (cardGeo) return cardGeo;
  const a = new THREE.PlaneGeometry(1, 1), b = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2), g = new THREE.BufferGeometry();
  const cat = (k: 'position' | 'normal' | 'uv', n: number) => { const out = new Float32Array((a.attributes[k]!.count + b.attributes[k]!.count) * n); out.set(a.attributes[k]!.array as Float32Array, 0); out.set(b.attributes[k]!.array as Float32Array, a.attributes[k]!.count * n); g.setAttribute(k, new THREE.BufferAttribute(out, n)); };
  cat('position', 3); cat('normal', 3); cat('uv', 2);
  const ia = Array.from(a.index!.array), nb = a.attributes.position!.count; g.setIndex([...ia, ...Array.from(b.index!.array).map(i => i + nb)]);
  return (cardGeo = g);
}
let cardMat: THREE.MeshStandardMaterial | null = null;
/** The one leaf material every hedge, topiary and planter shares. */
let sprayTex: THREE.CanvasTexture | null = null;
/** A soft spray of clipped leaves for hedges and topiary: even in tone (the plant's own colour does the shading), solid in the middle, ragged only at the edge. */
function leafSpray() {
  if (sprayTex) return sprayTex;
  return (sprayTex = canopyTexture(321, 70, 0));
}
export function leafCardMaterial() { return (cardMat ??= softFoliage(new THREE.MeshStandardMaterial({ map: leafSpray(), alphaTest: .42, side: THREE.DoubleSide, roughness: .82, metalness: 0 }))); }
/**
 * Foliage lit the way a mass of leaves is lit, not the way a flat card is: every card's normal is bent most of the way toward the
 * sky and is the same on both faces. The crown then shades as one soft volume (bright on top, darker where the colour says so)
 * and no single card flashes light or dark as the camera moves.
 */
export function softFoliage<T extends THREE.MeshStandardMaterial>(m: T): T {
  // Leaf cut-outs that never shimmer: alpha to coverage turns the hard leaf edge into a smooth one (with the canvas's antialiasing),
  // and the alpha is lifted as the texture gets smaller on screen, so distant hedges keep their fullness instead of thinning and blinking.
  m.alphaToCoverage = true;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize(transformedNormal * .3 + (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
      .replace('#include <alphatest_fragment>', `#ifdef USE_MAP
        { vec2 dkT = vMapUv * vec2( textureSize( map, 0 ) ); vec2 dkX = dFdx( dkT ), dkY = dFdy( dkT );
          float dkLod = max( 0.0, 0.5 * log2( max( dot( dkX, dkX ), dot( dkY, dkY ) ) ) );
          diffuseColor.a *= 1.0 + dkLod * 0.25; }
        #endif
        #include <alphatest_fragment>`);
  };
  m.customProgramCacheKey = () => 'softFoliage';
  return m;
}

function barkGeo() {
  // tapered trunk with a slight lean baked in
  const g = new THREE.CylinderGeometry(.55, 1, 1, 9, 4); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) + .5; p.setX(i, p.getX(i) + Math.sin(y * 3) * .06); }
  g.computeVertexNormals(); return g;
}

type TreeSpec = { x: number; z: number; s: number; kind: 'oak' | 'cypress' | 'blossom' };

/** Trees built from leaf cards: thousands of leaves in two draw calls, soft silhouettes, shading by depth. */
export function Trees({ list, clumps }: { list: TreeSpec[]; clumps: number }) {
  const cards = useRef<THREE.InstancedMesh>(null), trunks = useRef<THREE.InstancedMesh>(null), limbs = useRef<THREE.InstancedMesh>(null);
  const per = (t: TreeSpec) => (t.kind === 'cypress' ? Math.ceil(clumps * 1.2) : clumps * 2);
  const total = list.reduce((a, t) => a + per(t), 0);
  const leafMat = useMemo(() => softFoliage(new THREE.MeshStandardMaterial({ map: leafCluster(), alphaTest: .45, side: THREE.DoubleSide, roughness: .85, metalness: 0 })), []);
  const trunk = useMemo(barkGeo, []);
  useLayoutEffect(() => {
    const f = cards.current, tr = trunks.current, lb = limbs.current; if (!f || !tr || !lb) return;
    const r = rng(99), d = new THREE.Object3D(), c = new THREE.Color(); let n = 0, nl = 0;
    list.forEach((t, ti) => {
      const th = t.kind === 'cypress' ? 1.0 * t.s : 2.4 * t.s;
      d.position.set(t.x, th / 2, t.z); d.rotation.set(0, r() * 6.28, 0); d.scale.set(.2 * t.s + .06, th, .2 * t.s + .06); d.updateMatrix(); tr.setMatrixAt(ti, d.matrix);
      if (t.kind !== 'cypress') for (let k = 0; k < 4; k++) { // main limbs into the crown
        const a = (k / 4) * 6.28 + r(); d.position.set(t.x + Math.cos(a) * .5 * t.s, th + .45 * t.s, t.z + Math.sin(a) * .5 * t.s); d.rotation.set(Math.sin(a) * .7, 0, -Math.cos(a) * .7); d.scale.set(.09 * t.s, 1.3 * t.s, .09 * t.s); d.updateMatrix(); lb.setMatrixAt(nl++, d.matrix);
      }
      const cnt = per(t); const base = t.kind === 'blossom' ? null : new THREE.Color().setHSL(.25 + (ti % 5) * .012, .38 + (ti % 3) * .05, .3);
      for (let i = 0; i < cnt; i++) {
        let px: number, py: number, pz: number, sz: number, depth: number;
        if (t.kind === 'cypress') { const u = Math.pow(r(), .9); py = th + u * 5.2 * t.s; const w = (1 - u) * .8 * t.s + .15; const a = r() * 6.28, q = Math.sqrt(r()); px = Math.cos(a) * w * q; pz = Math.sin(a) * w * q; sz = (.7 + r() * .4) * t.s; depth = q; }
        else {
          // several sub-crowns make an irregular, natural outline
          const lobe = Math.floor(r() * 4), la = lobe * 1.6 + ti, lr = lobe ? 1.0 * t.s : 0;
          const cx = Math.cos(la) * lr, cz = Math.sin(la) * lr, cy = th + 1.6 * t.s + (lobe ? -.3 + r() * .6 : .5) * t.s;
          const a = r() * 6.28, b = Math.acos(2 * r() - 1), q = Math.pow(r(), .35);
          px = cx + Math.sin(b) * Math.cos(a) * 1.5 * q * t.s; py = cy + Math.cos(b) * 1.2 * q * t.s; pz = cz + Math.sin(b) * Math.sin(a) * 1.5 * q * t.s; sz = (1.0 + r() * .6) * t.s; depth = q;
        }
        d.position.set(t.x + px, py, t.z + pz); d.rotation.set((r() - .5) * 1.2, r() * 6.28, (r() - .5) * 1.2); d.scale.set(sz, sz, sz); d.updateMatrix(); f.setMatrixAt(n, d.matrix);
        const up = (py - th) / (4.5 * t.s);
        if (t.kind === 'blossom') c.set(['#fff6f0', '#ffe9ef', '#ffffff', '#fbe3c8', '#fff0f4'][Math.floor(r() * 5)]).multiplyScalar((.75 + depth * .3 + up * .1) * 1.3);
        else c.copy(base!).offsetHSL((r() - .5) * .04, (r() - .5) * .08, (r() - .5) * .06 + depth * .1 + up * .08 - .06);
        f.setColorAt(n, c); n++;
      }
    });
    f.count = n; lb.count = nl; [f, tr, lb].forEach(m => { m.instanceMatrix.needsUpdate = true; }); if (f.instanceColor) f.instanceColor.needsUpdate = true;
  }, [list, clumps]);
  return <group>
    <instancedMesh ref={trunks} args={[trunk, undefined, list.length]} castShadow><meshStandardMaterial color="#5a4637" roughness={.95} /></instancedMesh>
    <instancedMesh ref={limbs} args={[undefined, undefined, list.length * 4]} castShadow><cylinderGeometry args={[.6, 1, 1, 6]} /><meshStandardMaterial color="#5a4637" roughness={.95} /></instancedMesh>
    <instancedMesh ref={cards} args={[undefined, leafMat, total]} castShadow receiveShadow><planeGeometry args={[1, 1]} /></instancedMesh>
  </group>;
}

/**
 * Flower heads are 6 to 11 cm across. Far away that is a pixel or less, and a bright pixel that comes and goes reads as a flicker.
 * Past FLOWER_NEAR metres each head grows with distance so it keeps the same size on screen, and its colour eases toward the hedge
 * it sits on, so a far flower bed is a soft speckle instead of blinking white dots. Close up nothing changes.
 */
const FLOWER_NEAR = 16;
function steadyFlowers<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vDkFar;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { float dkD = -( modelViewMatrix * instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).z;
          transformed *= max( 1.0, dkD / ${FLOWER_NEAR.toFixed(1)} );
          vDkFar = smoothstep( ${FLOWER_NEAR.toFixed(1)}, ${(FLOWER_NEAR * 3.5).toFixed(1)}, dkD ); }
        #else
        vDkFar = 0.0;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vDkFar;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( .62, .7, .56 ), .7 * vDkFar );');
  };
  m.customProgramCacheKey = () => 'steadyFlowers';
  return m;
}

/** Instanced flowers and bushes. */
export function Blooms({ spots }: { spots: { x: number; z: number; y?: number; r: number; n: number; kind: 'flower' | 'bush' }[] }) {
  const flowers = useRef<THREE.InstancedMesh>(null), bushes = useRef<THREE.InstancedMesh>(null);
  const nf = spots.filter(s => s.kind === 'flower').reduce((a, s) => a + s.n, 0), nb = spots.filter(s => s.kind === 'bush').reduce((a, s) => a + s.n, 0) * 7;
  const leafMat = useMemo(() => softFoliage(new THREE.MeshStandardMaterial({ map: leafCluster(), alphaTest: .45, side: THREE.DoubleSide, roughness: .85 })), []);
  const flowerMat = useMemo(() => steadyFlowers(new THREE.MeshStandardMaterial({ roughness: .6 })), []);
  useLayoutEffect(() => {
    const f = flowers.current, b = bushes.current; if (!f || !b) return; const r = rng(55), d = new THREE.Object3D(), c = new THREE.Color(); let i = 0, j = 0;
    spots.forEach(s => { for (let k = 0; k < s.n; k++) {
      const a = r() * 6.28, q = Math.sqrt(r()) * s.r, x = s.x + Math.cos(a) * q, z = s.z + Math.sin(a) * q;
      if (s.kind === 'flower') { d.position.set(x, (s.y ?? 0) + .12 + r() * .12, z); d.rotation.set(0, 0, 0); const sc = .06 + r() * .05; d.scale.set(sc, sc, sc); d.updateMatrix(); f.setMatrixAt(i, d.matrix); c.set(['#ffffff', '#fff6e4', '#ffe9a8', '#f8f4ff', '#ffffff'][Math.floor(r() * 5)]); f.setColorAt(i, c); i++; }
      else { const sc = .55 + r() * .3; for (let q = 0; q < 7; q++) { d.position.set(x + (r() - .5) * .5, .32 + r() * .35, z + (r() - .5) * .5); d.rotation.set((r() - .5) * 1.4, r() * 6.28, (r() - .5) * 1.4); d.scale.setScalar(sc * (.8 + r() * .5)); d.updateMatrix(); b.setMatrixAt(j, d.matrix); c.setHSL(.26 + r() * .03, .38, .26 + r() * .1); b.setColorAt(j, c); j++; } }
    } });
    f.count = i; b.count = j;   // draw only what was placed: an unused instance sits at the world origin, in the middle of the avenue
    [f, b].forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }, [spots]);
  return <group>
    <instancedMesh ref={flowers} args={[undefined, flowerMat, Math.max(1, nf)]}><icosahedronGeometry args={[1, 1]} /></instancedMesh>
    <instancedMesh ref={bushes} args={[undefined, leafMat, Math.max(1, nb)]} castShadow receiveShadow><planeGeometry args={[1, 1]} /></instancedMesh>
  </group>;
}
