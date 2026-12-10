import { useCallback, useLayoutEffect, useRef } from "react";

/**
 * Fonction stable (même référence à chaque rendu) qui appelle toujours la dernière version de `fn` : à passer aux
 * composants mémoïsés (`memo`) d'une grande liste, pour qu'un clic ne redessine que les cases qui changent.
 */
export function useStableCallback<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const latest = useRef(fn);
  useLayoutEffect(() => {
    latest.current = fn;
  });
  return useCallback((...args: A) => latest.current(...args), []);
}
