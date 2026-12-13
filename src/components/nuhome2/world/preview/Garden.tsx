import { useContext, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { NightCtx, radialTexture } from '../theme';
import { starShape } from '../parts';
import { Blooms, Trees } from '../Grounds';
import { atmo } from '../atmosphere';

type ArcPoint = [number, number, number];
const tau = Math.PI * 2;
const curve = (points: ArcPoint[], radius: number, segments = 24) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), segments, radius, 6, false);
const ring = (r: number, y: number, tube: number) =>
  new THREE.TorusGeometry(r, tube, 6, 96).rotateX(-Math.PI/2).translate(0, y, 6.6);
const bar = (x:number, y:number, z:number, w:number, h:number, d:number) =>
  new THREE.BoxGeometry(w,h,d).translate(x,y,z);

function combine(parts: THREE.BufferGeometry[]) {
  const flat = parts.map(p => p.index ? p.toNonIndexed() : p);
  const merged = mergeGeometries(flat)!;
  flat.forEach(p => p.dispose());
  return merged;
}

// Keep the lettering, the real cut stars and the fluted pillars visible from
// every angle. Each metal or luminous finish becomes a single static draw.
function trim() {
  const brass = [], light = [], dark = [], glows = [], beds = [];
  for (const s of [-1,1]) {
    brass.push(bar(s*6.36,6.75,-12.47,.078,1.68,.08));
    brass.push(bar(0,6.75+s*.807,-12.47,12.76,.076,.08));
    for (const y of [1.23,5.01]) {
      brass.push(new THREE.TorusGeometry(.535,.043,6,36).rotateX(-Math.PI/2).translate(s*4.8,y,-11.8));
    }
    // Bronze shadow gaps and warm recessed strips at the eaves and steps.
    for (const [x,y,z,w] of [[17.95,6.48,-13.98,9.1],[10.4,8.13,-13.51,6.1],[3.4,5.59,-10.97,6.8]]) {
      dark.push(bar(s*x,y,z,w,.18,.055));
      light.push(bar(s*x,y-.04,z+.034,w-.04,.046,.024));
    }
    for (const [x,y,z] of [[8.04,1.13,-13.7],[12.8,1.13,-13.7],[17.42,1.08,-14.24],[21.65,1.08,-14.24],[4.8,1.15,-11.13]]) {
      dark.push(bar(s*x,y,z,.37,.12,.2));
      light.push(bar(s*x,y+.07,z,.31,.035,.15));
      glows.push(s*x,y+.18,z+.12);
    }
    glows.push(s*2.7,3.9,-13.85);
    // Amber lanterns down the approach, outside the manoeuvring area.
    for (let i=0; i<10; i++) {
      const z = 42+7.5*i, x = s*5.05;
      dark.push(new THREE.CylinderGeometry(.09,.16,.76,10).translate(x,.33,z),
        new THREE.CylinderGeometry(.07,.21,.16,10).translate(x,1.15,z));
      brass.push(new THREE.CylinderGeometry(.19,.18,.08,10).translate(x,.73,z),
        new THREE.SphereGeometry(.066,8,6).translate(x,1.26,z));
      light.push(new THREE.CylinderGeometry(.135,.115,.31,10).translate(x,.92,z));
      glows.push(x,.92,z);
      const bed = s*6.46;
      dark.push(bar(bed,.05,z,1.38,.23,6.82));
      brass.push(bar(bed-s*.69,.133,z,.045,.046,6.8));
      beds.push(bar(bed,.305,z,1.18,.36,6.66));
    }
  }
  light.push(bar(0,.413,-10.29,7.91,.036,.038), bar(0,.69,-10.69,7.36,.036,.038));
  const arch: ArcPoint[] = [];
  for (let i=0; i<=48; i++) {
    const x = -4.4+8.8*i/48;
    arch.push([x,4.9+Math.sqrt(5.55**2-x*x)-.064,-12.46]);
  }
  brass.push(curve(arch,.054,48));
  const halo = new THREE.BufferGeometry();
  halo.setAttribute('position',new THREE.Float32BufferAttribute(glows,3));
  return { brass:combine(brass), dark:combine(dark), light:combine(light), beds:combine(beds), halo };
}

// Brass and lapis mosaic set into the fountain plinth. The water follows the
// eight original parabolic trajectories, with the animated droplets above it.
function fountain(lite: boolean) {
  const brass: THREE.BufferGeometry[] = [ring(3.55,.215,.036),ring(2.83,.22,.042),ring(2.65,.55,.042),
    ring(1.282,2.035,.034),ring(.75,2.84,.032)];
  const lapis = [new THREE.RingGeometry(2.82,3.55,96).rotateX(-Math.PI/2).translate(0,.21,6.6)];
  const jets = [], lights: THREE.BufferGeometry[] = [ring(3.69,.164,.025),ring(2.682,.62,.026)];
  for (let i=0; i<24; i++) {
    const a=i*tau/24, x=Math.cos(a), z=Math.sin(a);
    const star = new THREE.ShapeGeometry(starShape(i%3===0?.286:.179));
    brass.push(star.rotateX(-Math.PI/2).rotateY(-a-Math.PI/2).translate(3.18*x,.225,6.6+3.18*z));
    if(i%3) continue;
    const points:ArcPoint[] = [];
    for(let k=0;k<=16;k++){
      const t=k/16, u=.78*t, r=(2.95-2.05*t)*.8;
      points.push([r*x,.2+.8*(.72+3.5*u-4.6*u*u),6.6+r*z]);
    }
    jets.push(curve(points,.022,lite?12:24));
    lights.push(new THREE.SphereGeometry(.083,10,6).translate(x*2.36,.765,6.6+z*2.36));
  }
  return { brass:combine(brass), lapis:combine(lapis), jets:combine(jets), lights:combine(lights) };
}

export function Garden({ lite }: {lite:boolean}) {
  const mix = useContext(NightCtx);
  const metal = useRef<THREE.MeshStandardMaterial>(null);
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  const halo = useRef<THREE.PointsMaterial>(null);
  const blue = useRef<THREE.MeshBasicMaterial>(null);
  const t = useMemo(trim, []);
  const f = useMemo(()=>fountain(lite),[lite]);
  const bloom = useMemo(()=>new THREE.CanvasTexture(radialTexture([
    [0,'rgba(255,249,211,1)'],[.13,'rgba(255,201,112,.62)'],[.42,'rgba(255,154,55,.19)'],[1,'rgba(255,140,40,0)'],
  ],128)),[]);
  const trees = useMemo(()=>[-1,1].flatMap(s=>Array.from({length:10},(_,i)=>({
    x:s*8.8,z:42+i*7.5,s:i%3===1?.91:.78,kind:i%3===1?'blossom' as const:'cypress' as const,
  }))),[]);
  const flowers = useMemo(()=>trees.flatMap(t=>Array.from({length:10},(_,i)=>{
    const x = Math.sign(t.x)*6.46, z = t.z+(i-4.5)*.64;
    return [
      { x, z, kind:'bush' as const, n:1, y:0, r:.24 },
      { x:x+.12*Math.sin(i), z, kind:'flower' as const, n:lite?2:4, y:.38, r:.34 },
    ];
  }).flat()),[trees,lite]);
  useFrame(()=>{
    const night = mix.current;
    metal.current!.emissiveIntensity = .09+.53*night;
    lamp.current!.color.setRGB(1,.74,.31).multiplyScalar(.51+night*.76);
    halo.current!.opacity = (.025+night*.8)*(1-.4*atmo.look.fog);
    blue.current!.opacity = .36+.62*night;
  });
  return <>
    <mesh geometry={t.brass}><meshStandardMaterial ref={metal} color="#e8b856" metalness={.7} roughness={.35} emissive="#ff9a22" /></mesh>
    <mesh geometry={t.dark}><meshStandardMaterial color="#172034" metalness={.48} roughness={.39}/></mesh>
    <mesh geometry={t.light}><meshBasicMaterial ref={lamp} toneMapped={false}/></mesh>
    <points geometry={t.halo} renderOrder={3}><pointsMaterial ref={halo} map={bloom} size={2.9} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false}/></points>
    <mesh geometry={f.lapis}><meshStandardMaterial color="#082653" roughness={.33} metalness={.31}/></mesh>
    <mesh geometry={f.brass}><meshStandardMaterial color="#efbc58" emissive="#dc8319" emissiveIntensity={.38} roughness={.34} metalness={.6}/></mesh>
    <mesh geometry={f.lights}><meshBasicMaterial ref={blue} color="#71efff" transparent depthWrite={false} toneMapped={false}/></mesh>
    <mesh geometry={f.jets}><meshBasicMaterial color="#b7f6ff" transparent opacity={.71} depthWrite={false} toneMapped={false}/></mesh>
    <mesh geometry={t.beds} receiveShadow><meshStandardMaterial color="#1e4626" roughness={1}/></mesh>
    <Trees list={trees} clumps={lite?15:32}/>
    <Blooms spots={flowers}/>
  </>;
}
