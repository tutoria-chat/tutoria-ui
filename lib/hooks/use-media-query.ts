'use client';

import { useEffect, useState } from 'react';

/** True while the media query matches. False on the server and on the first client render. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/** Wide enough to show a list and the item being edited side by side (16" laptops and up). */
export const SPLIT_VIEW_QUERY = '(min-width: 1400px)';

/** Ultrawide and large external monitors: room for the outline, the editor and a live test beside them. */
export const WIDE_VIEW_QUERY = '(min-width: 2200px)';
