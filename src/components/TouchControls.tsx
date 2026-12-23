import { useEffect, useRef, type PointerEvent } from "react";
import type { Game } from "../game/engine";

const REACH = 52;

/**
 * Left half: a stick that appears wherever the thumb lands.
 * Right half: hold to fire with auto-aim, drag to aim by hand.
 */
export function TouchControls({ game, boost }: { game: Game; boost: number }) {
  useEffect(() => {
    const t = game.touch;
    return () => {
      t.mx = t.my = t.ax = t.ay = 0;
      t.firing = false;
    };
  }, [game]);

  return (
    <div className="absolute inset-0 touch-none select-none [-webkit-touch-callout:none]">
      <Stick
        side="left"
        label="Drive"
        onMove={(x, y) => {
          game.touch.mx = x;
          game.touch.my = y;
        }}
      />
      <Stick
        side="right"
        label="Fire"
        onMove={(x, y, held) => {
          game.touch.ax = x;
          game.touch.ay = y;
          game.touch.firing = held;
        }}
      />
      <button
        type="button"
        aria-label="Boost"
        onPointerDown={(e) => {
          e.preventDefault();
          game.boost();
        }}
        className="absolute right-[calc(1.75rem+env(safe-area-inset-right))] bottom-[calc(11.5rem+env(safe-area-inset-bottom))] grid size-[4.5rem] touch-none place-items-center rounded-full border-4 border-ink text-lg font-bold text-ink landscape:right-[calc(12.5rem+env(safe-area-inset-right))] landscape:bottom-[calc(1.75rem+env(safe-area-inset-bottom))]"
        style={{ background: `conic-gradient(#ffd23f ${boost * 360}deg, #f7f9f0 0deg)` }}
      >
        Boost
      </button>
    </div>
  );
}

function Stick({
  side,
  label,
  onMove,
}: {
  side: "left" | "right";
  label: string;
  onMove: (x: number, y: number, held: boolean) => void;
}) {
  const zone = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const active = useRef<{ id: number; x: number; y: number } | null>(null);

  const move = (e: PointerEvent) => {
    const a = active.current;
    if (!a || a.id !== e.pointerId) return;
    let dx = e.clientX - a.x;
    let dy = e.clientY - a.y;
    const d = Math.hypot(dx, dy);
    if (d > REACH) {
      dx *= REACH / d;
      dy *= REACH / d;
    }
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
    onMove(dx / REACH, dy / REACH, true);
  };

  const down = (e: PointerEvent) => {
    if (active.current) return;
    zone.current!.setPointerCapture(e.pointerId);
    active.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const z = zone.current!.getBoundingClientRect();
    const b = base.current!;
    b.style.left = `${e.clientX - z.left - 64}px`;
    b.style.top = `${e.clientY - z.top - 64}px`;
    b.style.right = b.style.bottom = "auto";
    b.style.opacity = "1";
    onMove(0, 0, true);
  };

  const up = (e: PointerEvent) => {
    if (active.current?.id !== e.pointerId) return;
    active.current = null;
    knob.current!.style.transform = "";
    base.current!.removeAttribute("style");
    onMove(0, 0, false);
  };

  return (
    <div
      ref={zone}
      data-testid={`stick-${side}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      className={`absolute top-28 bottom-0 w-1/2 touch-none ${side === "left" ? "left-0" : "right-0"}`}
    >
      <div
        ref={base}
        className={`pointer-events-none absolute bottom-[calc(1.75rem+env(safe-area-inset-bottom))] grid size-32 place-items-center rounded-full border-4 border-ink/70 bg-chalk/25 opacity-80 ${
          side === "left" ? "left-[calc(1.5rem+env(safe-area-inset-left))]" : "right-[calc(1.5rem+env(safe-area-inset-right))]"
        }`}
      >
        <div
          ref={knob}
          className={`grid size-16 place-items-center rounded-full border-4 border-ink text-lg font-bold text-ink ${side === "left" ? "bg-chalk" : "bg-petal"}`}
        >
          {label}
        </div>
      </div>
    </div>
  );
}
