import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  BOSS_EVERY, ENEMIES, GARDENS, LEVELS_PER_GARDEN, TANKS,
  gardenIndex, gardenLevel, levelPlan, tankSpec, type TankSpec,
} from "../game/config";
import type { Snapshot, TankId, UpgradeId } from "../game/types";

function Button({
  children,
  onClick,
  quiet,
  focus,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  quiet?: boolean;
  focus?: boolean;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (focus && !disabled) ref.current?.focus({ preventScroll: true });
  }, [focus, disabled]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`press min-h-12 cursor-pointer rounded-xl px-6 py-2.5 font-display text-lg leading-none ${
        quiet ? "bg-moss text-chalk [--edge:#081410]" : "bg-sun text-ink [--edge:var(--color-sun-deep)]"
      }`}
    >
      {children}
    </button>
  );
}

function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-block min-w-7 rounded-md bg-chalk px-1.5 py-0.5 text-center font-sans text-base leading-tight font-bold text-ink">
      {children}
    </kbd>
  );
}

function Controls({ touch }: { touch: boolean }) {
  const rows: [ReactNode, string][] = touch
    ? [
        ["Left thumb", "Drag to drive"],
        ["Right thumb", "Hold to fire, drag to aim"],
        ["Boost", "Dodge shots, ram bugs"],
      ]
    : [
        [<><Key>W</Key> <Key>A</Key> <Key>S</Key> <Key>D</Key> or arrows</>, "Drive"],
        [<><Key>Space</Key> or click</>, "Fire"],
        [<Key>Shift</Key>, "Boost, dodge, ram"],
        ["Mouse", "Aim (auto when still)"],
        [<><Key>P</Key> / <Key>M</Key></>, "Pause / mute"],
      ];
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-lg leading-tight">
      {rows.map(([k, v]) => (
        <div key={v} className="contents">
          <dt className="whitespace-nowrap text-sun">{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function LockLabel({ level }: { level: number }) {
  return (
    <span className="flex flex-col items-center text-base leading-none text-chalk/75">
      <svg viewBox="0 0 24 24" className="mb-1 size-5" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" aria-hidden>
        <path d="M5 11h14v9H5zM8 11V7a4 4 0 0 1 8 0v4" />
      </svg>
      Lv {level}
    </span>
  );
}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

/** Side view of each tank, close enough to the 3D model to recognise. */
function TankIcon({ t }: { t: TankSpec }) {
  const { main, light, accent } = t.colors;
  const gun: Record<TankId, ReactNode> = {
    windup: <path d="M27 12.5h15" stroke="#d9dee6" strokeWidth={4} />,
    twin: <path d="M27 10h15M27 15h15" stroke="#d9dee6" strokeWidth={3} />,
    boomer: <path d="M28 12h11" stroke="#d9dee6" strokeWidth={8} />,
    sprinkler: <path d="M27 12.5h9m0-4 5-3v14l-5-3Z" stroke={hex(accent)} fill={hex(accent)} strokeWidth={2.5} />,
    longshot: <path d="M25 12.5h21" stroke={hex(accent)} strokeWidth={4} />,
  };
  return (
    <svg viewBox="0 0 48 32" className="h-8 w-12" strokeLinejoin="round" aria-hidden>
      {gun[t.id]}
      <rect x="13" y="6" width="17" height="12" rx={t.id === "windup" ? 6 : 3} fill={hex(light)} />
      <rect x="5" y="15" width="34" height="8" rx="3" fill={hex(main)} />
      <rect x="3" y="20" width="38" height="10" rx="5" fill="#0a0d10" />
      <path d="M9 25h.1M18 25h.1M27 25h.1M35 25h.1" stroke="#ffc62e" strokeWidth={5} strokeLinecap="round" />
    </svg>
  );
}

const tile = (on: boolean) =>
  `grid h-14 min-w-0 flex-1 place-items-center rounded-xl border-3 short:h-12 ${
    on ? "border-sun bg-moss" : "border-transparent bg-moss enabled:cursor-pointer enabled:hover:border-chalk/50 disabled:bg-moss/45"
  }`;

export function TankRow({ s, onTank }: { s: Snapshot; onTank: (id: TankId) => void }) {
  const now = tankSpec(s.tank);
  return (
    <section aria-label="Tank">
      <p className="mb-1.5 text-lg leading-tight">
        <span className="text-sun">{now.name}</span> {now.about}
      </p>
      <div className="flex gap-1.5">
        {TANKS.map((t) => {
          const open = t.unlock <= s.reached;
          return (
            <button
              key={t.id}
              type="button"
              disabled={!open}
              aria-pressed={t.id === s.tank}
              aria-label={open ? t.name : `${t.name}, unlocks at level ${t.unlock}`}
              title={open ? t.name : `${t.name}: reach level ${t.unlock}`}
              onClick={() => onTank(t.id)}
              className={tile(t.id === s.tank)}
            >
              {open ? <TankIcon t={t} /> : <LockLabel level={t.unlock} />}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function GardenRow({ s, onGarden }: { s: Snapshot; onGarden: (i: number) => void }) {
  const now = GARDENS[s.startGarden];
  return (
    <section aria-label="Starting garden">
      <p className="mb-1.5 text-lg leading-tight">
        <span className="text-sun">{now.name}</span> {now.about}
      </p>
      <div className="flex gap-1.5">
        {GARDENS.map((g, i) => {
          const level = gardenLevel(i);
          const open = level <= s.reached;
          return (
            <button
              key={g.name}
              type="button"
              disabled={!open}
              aria-pressed={i === s.startGarden}
              aria-label={open ? `${g.name}, start at level ${level}` : `${g.name}, unlocks at level ${level}`}
              title={open ? `${g.name}: start at level ${level}` : `${g.name}: reach level ${level}`}
              onClick={() => onGarden(i)}
              className={tile(i === s.startGarden)}
            >
              {open ? (
                <svg viewBox="0 0 48 32" className="h-8 w-12" aria-hidden>
                  <rect width="48" height="32" rx="6" fill={g.ground} />
                  <path d="M4 12V6m6 6V6m6 6V6m6 6V6m6 6V6m6 6V6m6 6V6m4 6V6M2 9h44" stroke={g.edge} strokeWidth={3} strokeLinecap="round" />
                </svg>
              ) : (
                <LockLabel level={level} />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function Menu({
  s,
  onStart,
  onTank,
  onGarden,
}: {
  s: Snapshot;
  onStart: () => void;
  onTank: (id: TankId) => void;
  onGarden: (i: number) => void;
}) {
  const level = gardenLevel(s.startGarden);
  return (
    <div className="safe absolute inset-0 flex overflow-y-auto">
      <div className="mx-auto mt-auto w-full max-w-md p-2 landscape:my-auto landscape:mr-0 landscape:ml-[4vw] short:max-w-sm short:p-0">
        <h1 className="stamp text-[clamp(3rem,14vw,5rem)] leading-[0.92] landscape:text-[clamp(2.6rem,min(7vw,13vh),5.5rem)] short:text-[2.1rem]">
          Lawn <br className="short:hidden" />
          Patrol
        </h1>
        <div className="mt-4 rounded-2xl bg-ink p-5 short:mt-2 short:p-3.5">
          <TankRow s={s} onTank={onTank} />
          <div className="h-4 short:h-2.5" />
          <GardenRow s={s} onGarden={onGarden} />
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 short:mt-3">
            <Button onClick={onStart} focus>
              {level > 1 ? `Start level ${level}` : "Start game"}
            </Button>
            {s.best > 0 && (
              <span className="text-xl leading-tight tabular-nums">
                Best score <span className="text-sun">{s.best.toLocaleString("en-US")}</span>
              </span>
            )}
          </div>
          {s.touch ? (
            <p className="mt-4 text-lg leading-tight short:mt-2.5">Left thumb drives. Hold right thumb to fire, drag it to aim.</p>
          ) : (
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-lg leading-tight">
              <span><Key>WASD</Key> drive</span>
              <span><Key>Space</Key> fire</span>
              <span><Key>Shift</Key> boost</span>
              <span>Mouse aims</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function Sheet({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="safe absolute inset-0 flex overflow-y-auto bg-ink/55">
      <div role="dialog" aria-modal="true" aria-label={label} className="m-auto w-full max-w-2xl">
        {children}
      </div>
    </div>
  );
}

export function Paused({ s, onResume, onQuit }: { s: Snapshot; onResume: () => void; onQuit: () => void }) {
  return (
    <Sheet label="Paused">
      <div className="mx-auto max-w-md rounded-2xl bg-ink p-6">
        <h2 className="mb-5 font-display text-4xl">Paused</h2>
        <Controls touch={s.touch} />
        <div className="mt-6 flex flex-wrap gap-4">
          <Button onClick={onResume} focus>
            Resume
          </Button>
          <Button onClick={onQuit} quiet>
            Quit to title
          </Button>
        </div>
      </div>
    </Sheet>
  );
}

const ICONS: Record<UpgradeId, ReactNode> = {
  damage: <path d="M6 27V14c0-6 4-9 7-11 3 2 7 5 7 11v13H6Zm0-5h14M24 10l3-3m-2 9h4" />,
  loader: <path d="M4 24 12 16 4 8m10 16 8-8-8-8m10 16V8" />,
  barrel: <path d="M4 9h18v5H4zM4 19h18v5H4zM22 7h5v9h-5zM22 17h5v9h-5z" />,
  tracks: <path d="M9 9h14a7 7 0 0 1 0 14H9A7 7 0 0 1 9 9Zm0 7h.1M16 16h.1M23 16h.1" />,
  hull: <path d="M16 3 27 7v9c0 7-5 11-11 13C10 27 5 23 5 16V7l11-4Zm0 7v12m-6-6h12" />,
  patch: <path d="M12 4h8v8h8v8h-8v8h-8v-8H4v-8h8V4Z" />,
  pierce: <path d="M3 16h25m-7-7 7 7-7 7M13 8a8 8 0 0 1 0 16" />,
  boost: <path d="M18 3 7 18h8l-2 11 12-16h-8l1-10Z" />,
};

/** What the next level adds, straight from the config. */
function nextUp(s: Snapshot) {
  const n = s.level + 1;
  const boss = levelPlan(n).boss;
  const fresh = Object.values(ENEMIES).find((e) => e.from === n && e.weight > 0);
  const moving = (n - 1) % LEVELS_PER_GARDEN === 0;
  const parts = [`${s.nextSize} x ${s.nextSize} m`];
  if (moving) parts.push("hull fully repaired");
  if (boss) parts.push(`boss: ${ENEMIES[boss].name}`);
  else if (fresh) parts.push(`new bugs: ${fresh.name}`);
  else parts.push(`next boss at level ${Math.ceil(n / BOSS_EVERY) * BOSS_EVERY}`);
  return { title: `Level ${n}: ${GARDENS[gardenIndex(n) % GARDENS.length].name}`, detail: parts.join(", ") };
}

export function UpgradePicker({
  s,
  onPick,
  onTank,
}: {
  s: Snapshot;
  onPick: (id: UpgradeId) => void;
  onTank: (id: TankId) => void;
}) {
  const next = nextUp(s);
  const fresh = s.reached === s.level + 1 && TANKS.find((t) => t.unlock === s.reached);
  // Ignore taps for a moment so a held fire thumb can't choose by accident.
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 450);
    return () => clearTimeout(t);
  }, []);
  return (
    <Sheet label="Choose an upgrade">
      <h2 className="stamp mb-4 text-center text-3xl leading-tight sm:text-5xl short:mb-2 short:text-2xl">Pick an upgrade</h2>
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4 landscape:grid-cols-3">
        {s.choices.map((c, i) => (
          <button
            key={c.id}
            type="button"
            onClick={() => armed && onPick(c.id)}
            className="press flex cursor-pointer items-center gap-4 rounded-2xl bg-ink p-3.5 text-left [--edge:#050c09] hover:bg-moss sm:flex-col sm:items-start sm:p-5 landscape:flex-col landscape:items-start short:flex-row short:items-center short:gap-3 short:p-3"
          >
            <span className="flex shrink-0 items-start justify-between sm:w-full landscape:w-full short:w-auto">
              <svg viewBox="0 0 32 32" className="size-11 text-sun sm:size-14 short:size-9" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {ICONS[c.id]}
              </svg>
              {!s.touch && <Key>{i + 1}</Key>}
            </span>
            <span>
              <span className="block font-display text-xl leading-tight short:text-base">{c.name}</span>
              <span className="mt-1 block text-xl leading-tight short:text-lg">{c.effect}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-4 rounded-2xl bg-ink p-4 sm:grid-cols-2 landscape:grid-cols-2 short:mt-3 short:p-3">
        <div>
          <p className="font-display text-lg leading-tight">{next.title}</p>
          <p className="mt-1.5 text-xl leading-tight short:text-lg">{next.detail}</p>
          <p className="mt-1.5 text-xl leading-tight tabular-nums short:text-lg">Hull now {s.hp}/{s.maxHp}</p>
        </div>
        <div>
          {fresh && <p className="mb-1 font-display text-lg leading-tight text-sun">New tank: {fresh.name}</p>}
          <TankRow s={s} onTank={onTank} />
          {!s.touch && s.reached > 1 && <p className="mt-2 text-lg leading-tight"><Key>T</Key> switches tank</p>}
        </div>
      </div>
    </Sheet>
  );
}

export function GameOver({ s, onRetry, onQuit }: { s: Snapshot; onRetry: () => void; onQuit: () => void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setArmed(true), 600);
    return () => clearTimeout(t);
  }, []);
  const stats: [string, string][] = [
    ["Level reached", String(s.level)],
    ["Bugs squashed", String(s.kills)],
    ["Top multiplier", `x${Math.max(1, s.bestCombo)}`],
    ["Best score", s.best.toLocaleString("en-US")],
  ];
  return (
    <Sheet label="Game over">
      <div className="mx-auto max-w-md rounded-2xl bg-ink p-6">
        <h2 className="font-display text-3xl leading-tight">The bugs got you</h2>
        <div className="mt-4 font-display text-6xl leading-none text-sun tabular-nums">{s.score.toLocaleString("en-US")}</div>
        <p className="mt-2 text-xl">{s.newBest ? "New best score!" : "points"}</p>
        <dl className="mt-5 grid grid-cols-[1fr_auto] gap-y-1.5 text-xl">
          {stats.map(([k, v]) => (
            <div key={k} className="contents">
              <dt>{k}</dt>
              <dd className="text-right tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-wrap gap-4">
          <Button onClick={onRetry} focus disabled={!armed}>
            Play again
          </Button>
          <Button onClick={onQuit} quiet disabled={!armed}>
            Title screen
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
