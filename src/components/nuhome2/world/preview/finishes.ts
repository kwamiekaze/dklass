import type { Edition, Finish } from './edition';
import { Vector4 } from 'three';

// The existing materials still supply normals, weather, shadows and physical reflections.
// Add local illumination before the tone mapper. These are analytic light footprints,
// so the number of lamps doesn't multiply the cost of every object in the scene.
const common = /* glsl */`
  varying vec3 estatePos;
  uniform vec4 estateState;
  float falloff(vec2 q) { return exp2(-dot(q,q)); }
  float ribbon(float x, float width) { return 1.0 - smoothstep(0.,width,abs(x)); }
  float avenue(float z) { return mod(z - 42.0 + 3.75, 7.5) - 3.75; }
`;

const surfaces: Record<Exclude<Finish,'sky'|'glass'>, string> = {
  stone: /* glsl */`
    // Soft occlusion under the entablature, at the ground, and behind the portico.
    float tower = 1. - smoothstep(2.67,2.83,abs(x-10.4));
    float eave = mix(6.4,8.,tower);
    float port = (1.-smoothstep(5.4,7.,x)) * (1.-smoothstep(-14.5,-11.1,z)) * step(-16.,z);
    float shadow = .68 + .32*smoothstep(.1,1.7,y);
    shadow *= 1. - .53*ribbon(y-eave+.01,.79) - .35*port;
    float cornice = 1. - smoothstep(0.,.28,abs(y-5.41));
    shadow *= 1. - cornice*.23*(1.-tower);
    float stepBack = min(abs(x-7.58),abs(x-13.22));
    shadow *= 1. - .38*ribbon(stepBack,.54)*(1.-tower);
    shadow *= 1. - .33*ribbon(y-4.92,.25)*ribbon(min(abs(x-15.4),abs(x-19.4)),1.66);
    float pane = min(abs(x-15.4),abs(x-19.4));
    float jamb = min(abs(pane-1.22),abs(abs(x-10.5)-1.18));
    shadow *= 1. - .25*ribbon(jamb,.20)*smoothstep(.9,1.1,y)*(1.-smoothstep(4.9,5.3,y));
    outgoingLight *= shadow * mix(vec3(.84,.84,.88),vec3(.24,.27,.4),night);
    // Paired warm uplights fan out on the pilasters, with a finer wash under the cornice.
    float dx = min(min(abs(x-8.04),abs(x-12.8)),min(abs(x-17.42),abs(x-21.65)));
    float up = falloff(vec2(dx/(.23+.135*y),(y-.85)*.29));
    float pool = falloff(vec2((x-2.7)*1.4,(y-3.85)*.98));
    float post = falloff(vec2((x-4.8)*1.7,(y-1.)*.34));
    float edge = exp2(-abs(y-eave+.22)*3.6);
    float beam = (1.38*up + 1.5*pool + post + .62*edge) * step(-14.9,z);
    beam += .44*exp2(-abs(y-6.24)*2.1)*step(z,-20.);
    outgoingLight += diffuseColor.rgb * vec3(1.,.50,.155) * night * beam;
  `,
  enamel: /* glsl */`
    float bevel = .45 + .55*smoothstep(5.95,8.4,y);
    vec3 lacquer = vec3(.011,.035,.096) * (bevel+.32*normal.y);
    outgoingLight = lacquer*(.62+.56*min(1.,outgoingLight.b)) + reflectedLight.indirectSpecular*.27;
    outgoingLight += vec3(.085,.044,.01)*night*ribbon(y-6.72,.79);
  `,
  gilding: /* glsl */`
    float shine = .5+.5*sin(4.6*y + estatePos.x*.25 + .9*normal.x);
    outgoingLight *= vec3(1.18,1.04,.83);
    outgoingLight += vec3(1.,.56,.105)*(.26+.41*shine+night*(1.25+shine));
  `,
  slate: /* glsl */`
    outgoingLight *= mix(vec3(.68,.76,.89), vec3(.36,.52,.95),night);
    outgoingLight += night*vec3(.06,.085,.16)*max(0.,normal.y);
  `,
  grass: /* glsl */`
    float dist = avenue(z);
    float side = smoothstep(37.,42.,z)*(1.-smoothstep(105.,120.,z));
    float tree = falloff(vec2((x-8.8)*.33,dist*.35))*side;
    float pin = falloff(vec2((x-5.05)*.79,dist*.64))*side;
    outgoingLight *= mix(vec3(.71,.88,.74),vec3(.14,.18,.32),night)*(1.-.58*tree);
    outgoingLight += vec3(.54,.29,.07)*night*pin;
  `,
  drive: /* glsl */`
    vec2 pos = estatePos.xz;
    float radius = length(pos-vec2(0.,6.6));
    float rim = max(radius-4.,0.);
    float border = max(abs(x-16.9)-12.2,0.);
    float island = length(vec2(border, max(abs(z-10.8)-2.6,0.)));
    float shade = min(rim,min(island,abs(z+8.42)));
    float verge = smoothstep(34.,39.,z)*(1.-smoothstep(104.,118.,z));
    float edge = max(0.,4.1-x);
    float nightLight = falloff(vec2(edge*.59,avenue(z)*.57))*verge;
    float lamp = falloff(vec2((abs(x-18.15)-6.5)*.26,(z-9.4)*.21))
               + .7*falloff(vec2((x-23.05)*.27,(z+8.2)*.22));
    float doors = falloff(vec2(x*.21,(z+9.)*.24));
    // The string of stars reflected on the drive. Intersect the sightline
    // with the canopy plane and follow the same parabolic sag as the wire.
    float along = (11.8-z)/min(-.01,estatePos.z-cameraPosition.z);
    float sx = abs(estatePos.x + along*(estatePos.x-cameraPosition.x));
    float sy = 2.72 + 3.4*sx*sx/324.;
    float gold = ribbon(along*cameraPosition.y-sy,1.25) * (1.-smoothstep(17.1,18.,sx))
               * step(11.8,z)*step(estatePos.z+.01,cameraPosition.z);
    float smudge = sin(8.9*sx);
    outgoingLight += vec3(1.,.46,.085)*gold*(.8+.2*smudge)*night*(.034+rain*.42);
    float glass = .86 + .14*sin(pos.y*3.7+sin(pos.x*5.5));
    outgoingLight *= vec3(.69,.76,.88)*(1.-.46*exp2(-shade*2.7));
    outgoingLight *= 1.-.26*verge*ribbon(edge,1.35);
    outgoingLight += night*(vec3(1.,.55,.19)*(.16*lamp+.23*nightLight+.17*doors)
                         + vec3(.025,.27,.36)*exp2(-rim*1.4));
    // Project the facade and jets into the wet surface along the reflected sightline.
    vec3 sight = estatePos - cameraPosition;
    float span = max(.02, cameraPosition.y);
    float t = (-12.5-z)/min(-.01,sight.z);
    float rx = abs(pos.x + t*sight.x);
    float hy = t*span;
    float windows = min(min(abs(rx-10.5),abs(rx-6.55)),min(abs(rx-15.4),abs(rx-19.4)));
    float reflection = (.44*ribbon(windows,1.6) + .62*ribbon(rx,3.2))*ribbon(hy-3.,3.9);
    reflection += .8*ribbon(rx,7.)*ribbon(hy-7.,1.55);
    float tf = (6.6-z)/min(-.01,sight.z);
    float jets = ribbon(pos.x+tf*sight.x,2.9)*ribbon(tf*span-1.85,2.25);
    outgoingLight += (vec3(1.,.58,.20)*reflection*step(-12.5,z) + vec3(.05,.59,.93)*jets*step(6.6,z))
       * step(sight.z,-.01)*glass*(.065+.59*rain)*(.18+.82*night);
  `,
  water: /* glsl */`
    vec2 basin = estatePos.xz-vec2(0.,6.6);
    float waves = sin(length(basin)*24.-estateState.w*3.7+sin(13.*basin.x+estateState.w));
    float caustic = pow(.5+.5*waves,5.);
    outgoingLight = outgoingLight*vec3(.29,.79,.92) + vec3(.015,.41,.54)*(.32+night+.31*caustic);
  `,
};

// This dome is a display-space shader. Shape the horizon and a dust lane around
// the same galactic plane as the existing stars, underneath the moving clouds.
const sky = /* glsl */`
  float haze = exp2(-h*5.2);
  vec3 daylight = mix(vec3(.16,.50,.89),vec3(1.,.81,.62),haze);
  daylight += vec3(1.,.82,.57)*(.19*pow(sd,5.)+.26*pow(sd,31.));
  d = mix(d,daylight,.60);
  float galaxy = abs(dot(P,normalize(vec3(.3,.8,.5))));
  float filaments = noise(P.xz*8.+P.y*4.)*.6+noise(P.xy*21.)*.3+noise(P.yz*49.)*.1;
  float mist = exp2(-abs(galaxy-.034)*12.)*smoothstep(.14,.78,filaments);
  n = vec3(.008,.025,.093)+vec3(.47,.19,.32)*haze+vec3(.03,.125,.26)*exp2(-h*2.7);
  n += vec3(.16,.21,.4)*pow(md,13.) + vec3(.16,.22,.34)*mist*smoothstep(.05,.32,h);
  n += vec3(.37,.12,.05)*pow(haze,2.)*(.4+.6*filaments);
`;

export function makeFinish(state: Vector4): Edition['finish'] {
  return (kind, material) => {
    const compile = material.onBeforeCompile, key = material.customProgramCacheKey;
    const originalKey = key.call(material);
    material.customProgramCacheKey = () => originalKey + '/estate/' + kind;
    material.onBeforeCompile = (shader, gl) => {
      compile.call(material, shader, gl);
      if (kind === 'glass') {
        shader.fragmentShader = shader.fragmentShader.replace('gl_FragColor = vec4(outc, 1.0);', `
          // Cool sky reflected in the upper glass, warm light lower in each room.
          float glassTop = smoothstep(-.42,.52,vO.y);
          float recess = 1. - .55*smoothstep(.35,.52,max(abs(vO.x),abs(vO.y)));
          outc = mix(outc*vec3(.76,.89,1.)*recess, vec3(.16,.39,.67), .46*glassTop*(1.-uNight));
          outc += uNight*(vec3(.02,.045,.093)*glassTop + vec3(.65,.24,.04)*on*recess*(1.-glassTop));
          gl_FragColor = vec4(outc,1.);
        `);
        return;
      }
      if (kind === 'sky') {
        shader.fragmentShader = shader.fragmentShader.replace('vec3 col = mix(d,n,uMix);', sky + '\nvec3 col = mix(d,n,uMix);');
        return;
      }
      shader.uniforms.estateState = { value: state };
      shader.vertexShader = 'varying vec3 estatePos;\n' + shader.vertexShader.replace(
        '#include <worldpos_vertex>', '#include <worldpos_vertex>\n estatePos = (modelMatrix*vec4(transformed,1.)).xyz;');
      shader.fragmentShader = common + shader.fragmentShader.replace('#include <opaque_fragment>', `
        {
          float night = estateState.x, rain = estateState.y;
          float x = abs(estatePos.x), y = estatePos.y, z = estatePos.z;
          ${surfaces[kind]}
        }
        #include <opaque_fragment>`);
    };
    material.needsUpdate = true;
    return () => {
      material.onBeforeCompile = compile;
      material.customProgramCacheKey = key;
      material.needsUpdate = true;
    };
  };
}
