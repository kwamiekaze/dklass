import { createContext, useContext, useLayoutEffect, type ComponentType } from 'react';
import type { Material } from 'three';
import type { Stop } from '../views';

export type Finish = 'drive' | 'grass' | 'stone' | 'enamel' | 'gilding' | 'slate' | 'sky' | 'glass' | 'water';
export type Edition = {
  Details: ComponentType<{ lite: boolean; reducedMotion: boolean }>;
  arrival: (progress: number, narrow: boolean) => Stop;
  finish: (kind: Finish, material: Material) => () => void;
};

// Only the /gpt lazy chunk supplies an edition. Do not touch shared Three shader chunks
// or module-level materials, which can outlive navigation back to the home page.
export const EditionContext = createContext<Edition | undefined>(undefined);
export function useEdition(kind: Finish, ...materials: Material[]) {
  const edition = useContext(EditionContext);
  useLayoutEffect(() => {
    if (!edition) return;
    const reset = materials.map(m => edition.finish(kind, m));
    return () => reset.forEach(fn => fn());
    // The callers pass a fixed number of memoized materials.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition, kind, ...materials]);
}
