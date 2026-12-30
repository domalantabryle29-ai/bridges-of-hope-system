import { useEffect, useRef } from 'react';

/** Scrolls a month sheet sideways so the highlighted day is in view when it opens. */
export function useScrollToToday(ready: boolean, month: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const cell = ref.current?.querySelector<HTMLElement>('th.today');
    if (ready && ref.current && cell) ref.current.scrollLeft = Math.max(0, cell.offsetLeft - ref.current.clientWidth / 2);
  }, [ready, month]);
  return ref;
}
