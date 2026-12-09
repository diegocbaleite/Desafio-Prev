import { cn } from "@/lib/utils";

/** Mascote do TchapIA: robozinho em SVG nas cores do portal (animações em index.css, desligadas com prefers-reduced-motion). */
export function RoboMascote({ className, acenando = false }: { className?: string; acenando?: boolean }) {
  return (
    <svg viewBox="0 0 120 120" className={cn("robo", className)} aria-hidden focusable="false">
      {/* sombra */}
      <ellipse className="robo-sombra" cx="60" cy="113" rx="26" ry="4" fill="#000" opacity="0.15" />
      <g className="robo-corpo">
        {/* antena */}
        <line x1="60" y1="22" x2="60" y2="10" stroke="#26816b" strokeWidth="4" strokeLinecap="round" />
        <circle className="robo-luz" cx="60" cy="8" r="6" fill="#00c59b" stroke="#fff" strokeWidth="2" />
        {/* orelhas */}
        <rect x="14" y="40" width="10" height="20" rx="4" fill="#26816b" />
        <rect x="96" y="40" width="10" height="20" rx="4" fill="#26816b" />
        {/* cabeça */}
        <rect x="22" y="22" width="76" height="56" rx="20" fill="#38ba9b" stroke="#fff" strokeWidth="3" />
        {/* visor */}
        <rect x="32" y="33" width="56" height="34" rx="14" fill="#004c6c" />
        {/* olhos */}
        <g className="robo-olhos">
          <ellipse cx="47" cy="48" rx="6" ry="7" fill="#7fffe0" />
          <ellipse cx="73" cy="48" rx="6" ry="7" fill="#7fffe0" />
          <circle cx="49" cy="45" r="2" fill="#fff" />
          <circle cx="75" cy="45" r="2" fill="#fff" />
        </g>
        {/* sorriso */}
        <path d="M50 58 Q60 65 70 58" stroke="#7fffe0" strokeWidth="3" fill="none" strokeLinecap="round" />
        {/* bochechas */}
        <circle cx="38" cy="60" r="3" fill="#ff9db0" opacity="0.8" />
        <circle cx="82" cy="60" r="3" fill="#ff9db0" opacity="0.8" />
        {/* corpo */}
        <rect x="38" y="80" width="44" height="26" rx="10" fill="#26816b" stroke="#fff" strokeWidth="3" />
        <circle cx="60" cy="93" r="5" fill="#00c59b" />
        {/* braços */}
        <rect x="26" y="84" width="10" height="16" rx="5" fill="#38ba9b" stroke="#fff" strokeWidth="2" />
        <rect
          className={cn("robo-braco", acenando && "robo-acenando")}
          x="84" y="84" width="10" height="16" rx="5" fill="#38ba9b" stroke="#fff" strokeWidth="2"
        />
      </g>
    </svg>
  );
}
