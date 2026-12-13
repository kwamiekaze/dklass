import { useContext, useEffect, useMemo } from 'react';
import { Vector4 } from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import Scene, { type SceneProps } from '../Scene';
import { NightCtx } from '../theme';
import { atmo } from '../atmosphere';
import type { Edition } from './edition';
import { makeFinish } from './finishes';
import { Garden } from './Garden';

const arrival: Edition['arrival'] = (t, narrow) => {
  const u = t * t * (3 - 2 * t);
  return narrow
    ? { p: [-4.6 + u*2, 5.6 + u, 24 - u*2], l: [0, 5.2, -12], fov: 52 }
    : { p: [-10 + u*4.4, 6 + u*1.25, 27 - u*2.8], l: [-3.4, 6.25, -12], fov: 42 };
};

export default function PreviewScene(props: SceneProps) {
  const edition = useMemo<Edition>(() => {
    const state = new Vector4();
    return {
      arrival, finish: makeFinish(state),
      Details({ lite, reducedMotion }) {
        const mix = useContext(NightCtx);
        const canvas = useThree(s => s.gl.domElement);
        const setFrameloop = useThree(s => s.setFrameloop);
        useEffect(() => {
          if (typeof IntersectionObserver === 'undefined') return;
          const observer = new IntersectionObserver(([entry]) => {
            setFrameloop(entry.isIntersecting ? 'always' : 'never');
          }, { rootMargin: '80px' });
          observer.observe(canvas);
          return () => { observer.disconnect(); setFrameloop('always'); };
        }, [canvas, setFrameloop]);
        useFrame(({ clock }) => {
          state.set(mix.current, atmo.look.rain, atmo.deep, reducedMotion ? 0 : clock.elapsedTime);
        });
        return <Garden lite={lite} />;
      },
    };
  }, []);
  return <Scene {...props} edition={edition} />;
}
