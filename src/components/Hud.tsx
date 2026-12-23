import type { ReactNode, Ref } from "react";
import type { Snapshot } from "../game/types";

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        // Drop focus so Space keeps firing instead of re-pressing the button.
        e.currentTarget.blur();
        onClick();
      }}
      className="pointer-events-auto grid size-11 cursor-pointer place-items-center rounded-xl bg-ink text-chalk hover:bg-moss"
    >
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children}
      </svg>
    </button>
  );
}

export function Hud({
  s,
  mapRef,
  onPause,
  onMute,
}: {
  s: Snapshot;
  mapRef: Ref<HTMLCanvasElement>;
  onPause: () => void;
  onMute: () => void;
}) {
  const hull = s.hp / s.maxHp;
  const cleared = s.total ? 1 - s.left / s.total : 0;
  const hullColor = hull > 0.5 ? "bg-[#6fdc6a]" : hull > 0.25 ? "bg-sun" : "bg-petal";

  return (
    <div className="safe pointer-events-none absolute inset-0 select-none">
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <div className="w-32 sm:w-56">
          <div className="stamp text-2xl leading-none tabular-nums sm:text-4xl" data-testid="score">
            {s.score.toLocaleString("en-US")}
          </div>
          <div className="mt-2.5 rounded-lg bg-ink p-1.5">
            <div
              className="h-3 overflow-hidden rounded bg-moss"
              role="meter"
              aria-label="Hull"
              aria-valuemin={0}
              aria-valuemax={s.maxHp}
              aria-valuenow={s.hp}
            >
              <div className={`h-full rounded ${hullColor} transition-[width] duration-150`} style={{ width: `${hull * 100}%` }} />
            </div>
            <div className="mt-1 flex justify-between px-0.5 text-base leading-none">
              <span>Hull</span>
              <span className="tabular-nums">{s.hp}/{s.maxHp}</span>
            </div>
          </div>
          {s.combo > 1 && (
            <div className="mt-2 flex items-center gap-2">
              <span className="stamp text-2xl leading-none !text-sun">x{s.combo}</span>
              <span className="h-2 w-16 overflow-hidden rounded bg-ink">
                <span className="block h-full bg-sun" style={{ width: `${s.comboLeft * 100}%` }} />
              </span>
            </div>
          )}
        </div>

        <div className="w-28 text-center sm:w-64">
          <div className="stamp text-lg leading-none sm:text-2xl">Level {s.level}</div>
          <div className="mt-2 h-2.5 overflow-hidden rounded bg-ink p-0.5">
            <div className="h-full rounded-sm bg-chalk transition-[width] duration-200" style={{ width: `${cleared * 100}%` }} />
          </div>
          <div className="mt-1.5 inline-block rounded-md bg-ink px-2 py-0.5 text-base leading-tight tabular-nums">
            {s.left} {s.left === 1 ? "bug" : "bugs"} left
          </div>
          {s.boss && (
            <div className="mt-1.5 rounded-lg bg-ink p-1.5">
              <div className="mb-1 text-lg leading-none">{s.boss.name}</div>
              <div className="h-3 overflow-hidden rounded bg-moss">
                <div className="h-full bg-petal transition-[width] duration-100" style={{ width: `${s.boss.hp * 100}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2">
          <div className="flex gap-2">
          <IconButton label={s.muted ? "Turn sound on (M)" : "Mute sound (M)"} onClick={onMute}>
            <path d="M4 9v6h4l5 4V5L8 9H4Z" />
            {s.muted ? <path d="m17 9 5 6m0-6-5 6" /> : <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a9 9 0 0 1 0 12" />}
          </IconButton>
          <IconButton label="Pause (P)" onClick={onPause}>
            <path d="M8 5v14M16 5v14" strokeWidth={4} />
          </IconButton>
          </div>
          <canvas
            ref={mapRef}
            width={256}
            height={256}
            role="img"
            aria-label="Map of the garden"
            className="size-24 rounded-xl bg-ink sm:size-32 short:size-24"
          />
        </div>
      </div>

      {s.banner && (
        <div key={s.banner.id} className="banner-in absolute inset-x-0 top-[27%] px-4 text-center" role="status">
          <div className="stamp text-5xl leading-none sm:text-7xl">{s.banner.title}</div>
          <div className="mt-4 inline-block rounded-lg bg-ink px-4 py-1.5 text-xl leading-tight sm:text-2xl">{s.banner.sub}</div>
          {s.banner.extra && <div className="stamp mt-3 text-lg leading-tight !text-sun sm:text-2xl">{s.banner.extra}</div>}
        </div>
      )}

      {!s.touch && (
        <div className="absolute inset-x-0 bottom-5 flex justify-center gap-3">
          <Gauge label="Boost" hint="Shift" value={s.boost} />
          {s.scatter > 0 && <Gauge label="Scatter" value={s.scatter} />}
        </div>
      )}
      {s.touch && s.scatter > 0 && (
        <div className="absolute inset-x-0 bottom-6 flex justify-center">
          <Gauge label="Scatter" value={s.scatter} />
        </div>
      )}
    </div>
  );
}

function Gauge({ label, hint, value }: { label: string; hint?: string; value: number }) {
  const ready = value >= 0.995;
  return (
    <div className="w-32 rounded-lg bg-ink p-2">
      <div className="mb-1.5 flex justify-between text-lg leading-none">
        <span>{label}</span>
        {hint && <span className={ready ? "text-sun" : "text-chalk/60"}>{hint}</span>}
      </div>
      <div className="h-2 overflow-hidden rounded bg-moss">
        <div className={`h-full ${ready || !hint ? "bg-sun" : "bg-sky"}`} style={{ width: `${Math.min(1, value) * 100}%` }} />
      </div>
    </div>
  );
}
