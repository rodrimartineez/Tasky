import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './ClampedText.module.css';

/**
 * Texto que se muestra en 3 líneas como mucho (con puntos suspensivos). Si no cabe, aparece una flechita para
 * desplegarlo o contraerlo. Empieza siempre contraído.
 */
export function ClampedText({ className, children }: { className?: string; children: ReactNode }) {
  const textRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // Mientras está contraído se mide si el texto supera las 3 líneas; desplegado no hace falta (el botón se queda).
  useLayoutEffect(() => {
    const el = textRef.current;
    if (!el || open) return;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open, children]);

  return (
    <div className={className}>
      <div ref={textRef} className={open ? styles.full : styles.clamped}>
        {children}
      </div>
      {(overflows || open) && (
        <button
          type="button"
          className={`${styles.toggle} ${open ? styles.toggleOpen : ''}`}
          aria-expanded={open}
          aria-label={open ? 'Contraer descripción' : 'Desplegar descripción'}
          title={open ? 'Contraer' : 'Desplegar'}
          onClick={() => setOpen((v) => !v)}
        >
          <ChevronDown />
        </button>
      )}
    </div>
  );
}
