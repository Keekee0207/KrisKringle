import { useEffect, useRef } from 'react';

export function RedDotCursor() {
  const dotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const dot = dotRef.current;
    if (!dot) return;
    if (window.matchMedia('(hover: none), (pointer: coarse)').matches) return;

    let x = -100;
    let y = -100;
    let tx = -100;
    let ty = -100;
    let raf = 0;

    const onMove = (e: MouseEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      dot.classList.remove('is-gone');

      const target = e.target as HTMLElement | null;
      if (!target) return;
      const isText = Boolean(target.closest('input, textarea, select, [contenteditable]'));
      const isHot = Boolean(target.closest('a, button, .bulb, .address-chip, label'));
      dot.classList.toggle('is-text', isText);
      dot.classList.toggle('is-hot', !isText && isHot);
    };

    const onDown = () => dot.classList.add('is-down');
    const onUp = () => dot.classList.remove('is-down');
    const onLeave = () => dot.classList.add('is-gone');

    const loop = () => {
      x += (tx - x) * 0.35;
      y += (ty - y) * 0.35;
      dot.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
      raf = requestAnimationFrame(loop);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mousedown', onDown);
    window.addEventListener('mouseup', onUp);
    document.addEventListener('mouseleave', onLeave);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('mouseup', onUp);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, []);

  return <div ref={dotRef} className="red-dot is-gone" aria-hidden="true" />;
}
