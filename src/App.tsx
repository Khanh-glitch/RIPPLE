import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { game } from "./game";
import { Home, MapScreen, Brief, Settings } from "./ui/Screens";
import { Hud, PauseCard, ResultCard, GuideCard } from "./ui/Hud";

export default function App() {
  const cv = useRef<HTMLCanvasElement>(null);
  const ov = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const s = useSyncExternalStore(game.subscribe, game.getSnap);
  useEffect(() => {
    try {
      game.attach(cv.current!, ov.current!);
    } catch (e) {
      window.RIPPLE_BOOT?.fail();
      setErr(String((e as Error).message || e));
    }
  }, []);
  if (err)
    return (
      <div className="loading" style={{ padding: 24, textAlign: "center", letterSpacing: 0 }}>
        WebGL2 is required to play RIPPLE.<br />{err}
      </div>
    );
  const play = s.screen === "play" || (s.screen === "guide" && game.guideReturn === "play");
  return (
    <>
      <div id="stage">
        <canvas ref={cv} />
        <canvas ref={ov} className="ov" />
      </div>
      <div className="ui" onContextMenu={(e) => e.preventDefault()}>
        {s.screen === "home" && <Home s={s} />}
        {s.screen === "map" && <MapScreen s={s} />}
        {s.screen === "brief" && <Brief s={s} />}
        {s.screen === "settings" && <Settings s={s} />}
        {play && <Hud s={s} />}
        {s.screen === "play" && s.paused && !s.result && <PauseCard s={s} />}
        {s.screen === "play" && s.result && <ResultCard s={s} />}
        {s.screen === "guide" && <GuideCard s={s} />}
      </div>
    </>
  );
}
