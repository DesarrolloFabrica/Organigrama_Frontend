import { useCallback, useLayoutEffect, useRef, useState } from "react";

type OrgSkillTruncatedLabelProps = {
  text: string;
  className?: string;
};

/**
 * Etiqueta de skill que se corta con «…» (clase `truncate`). Solo cuando el
 * texto no cabe añade `title` con el nombre completo, de modo que el
 * navegador lo muestre como tooltip al pasar el puntero. El texto completo
 * permanece en el DOM (el corte es solo visual), así que los lectores de
 * pantalla siempre lo leen entero.
 *
 * No cambia dimensiones, colores ni comportamiento: mide al montar, al
 * cambiar el texto y al entrar el puntero (por si el ancho cambió).
 */
export function OrgSkillTruncatedLabel({ text, className }: OrgSkillTruncatedLabelProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [truncated, setTruncated] = useState(false);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setTruncated(el.scrollWidth > el.clientWidth + 1);
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [text, measure]);

  return (
    <span
      ref={ref}
      className={className}
      title={truncated ? text : undefined}
      data-skill-label-truncated={truncated ? "true" : undefined}
      onPointerEnter={measure}
    >
      {text}
    </span>
  );
}
