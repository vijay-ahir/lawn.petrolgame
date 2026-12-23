import { useEffect, useRef, useState } from "react";
import { Hud } from "./components/Hud";
import { GameOver, Menu, Paused, UpgradePicker } from "./components/Screens";
import { TouchControls } from "./components/TouchControls";
import { Game } from "./game/engine";
import type { Snapshot } from "./game/types";

export default function App() {
  const stage = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [s, setS] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let g: Game;
    try {
      g = new Game(stage.current!, overlay.current!, setS);
    } catch (err) {
      console.error(err);
      setFailed(true);
      return;
    }
    setGame(g);
    return () => g.dispose();
  }, []);

  const inPlay = s?.phase === "playing" || s?.phase === "paused";

  return (
    <main className="fixed inset-0 overflow-hidden">
      <div ref={stage} className="absolute inset-0" />
      <div ref={overlay} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden />

      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-ink p-6 text-center text-2xl">
          <p className="max-w-md">
            Lawn Patrol needs WebGL to draw its 3D garden. Turn on hardware acceleration in your browser settings, then
            reload the page.
          </p>
        </div>
      )}

      {game && s && (
        <>
          {s.phase === "playing" && s.touch && <TouchControls game={game} boost={s.boost} />}
          {inPlay && <Hud s={s} mapRef={game.setMap} onPause={game.togglePause} onMute={game.toggleMute} />}
          {s.phase === "menu" && <Menu s={s} onStart={game.start} onTank={game.chooseTank} onGarden={game.chooseGarden} />}
          {s.phase === "paused" && <Paused s={s} onResume={game.togglePause} onQuit={game.toMenu} />}
          {s.phase === "upgrade" && <UpgradePicker s={s} onPick={game.pick} onTank={game.chooseTank} />}
          {s.phase === "over" && <GameOver s={s} onRetry={game.start} onQuit={game.toMenu} />}
        </>
      )}
    </main>
  );
}
