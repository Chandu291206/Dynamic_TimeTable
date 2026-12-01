import { useEffect } from 'react';

/**
 * Runs a data-loading function when its dependencies change (the web's `useEffect(() => { load() }, [...])`).
 * Loaders set loading/error state before awaiting the network — an intentional sync with an external
 * system. If `load` returns a function it is used as the effect cleanup.
 */
export default function useFetchEffect(load, deps) {
  useEffect(() => {
    const result = load();
    return typeof result === 'function' ? result : undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
