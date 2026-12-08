import { useEffect, useEffectEvent } from 'react';


export default function useKeydown(onKeyDown, active = true) {
  const handle = useEffectEvent((e) => onKeyDown(e));

  useEffect(() => {
    if (!active) return;
    const listener = (e) => handle(e);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [active]);
}
