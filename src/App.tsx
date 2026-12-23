import { useEffect, useState } from "react";
import { boot, DEMO } from "#entry";
import { APP_NAME } from "./config";
import { useStore } from "./lib/store";
import { CalendarScreen } from "./screens/Calendar";
import { ListScreen } from "./screens/List";
import { MapScreen } from "./screens/Map";
import { MyPage } from "./screens/MyPage";
import { TripScreen, type Tab } from "./screens/Trip";
import { setHome, type HomeTab } from "./ui/home";

type Route = { name: HomeTab } | { name: "me" } | { name: "trip"; id: string; tab: Tab; day: string | null };
function parse(): Route {
  const [, a, id, tab, day] = location.hash.split("/");
  if (location.hash.startsWith("#/me")) return { name: "me" };
  if (a === "trip" && id) return { name: "trip", id, tab: (["book", "plan", "wish", "todo", "cost"].includes(tab) ? tab : "plan") as Tab, day: /^\d{4}-\d\d-\d\d$/.test(day ?? "") ? day : null };
  const home: HomeTab = a === "cal" || a === "map" ? a : "list";
  setHome(home);
  return { name: home };
}
export function App() {
  const s = useStore();
  const [r, setR] = useState(parse);
  useEffect(() => {
    const f = () => setR(parse());
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  return (
    <div className="app">
      <div className="scene" /><div className="scrim" />
      {s.phase === "ready" ? (
        <div className="page">
          {s.offline && <p className="offline" role="status">オフラインです。最後に読み込んだ内容を表示しています</p>}
          {r.name === "me" ? <MyPage /> : r.name === "trip" ? <TripScreen key={r.id} id={r.id} tab={r.tab} day={r.day} /> : r.name === "cal" ? <CalendarScreen /> : r.name === "map" ? <MapScreen /> : <ListScreen />}
        </div>
      ) : (
        <main className="gate">
          <h1 className="brush">{APP_NAME}</h1>
          {s.phase === "uninvited" ? <p>招待制です。<br />招待された方は、届いたリンクから開いてください。</p>
            : s.phase === "error" ? <><p role="alert">{s.message}</p><button className="btn main" onClick={() => void boot()}>もう一度開く</button></>
              : <p className="late" role="status">{s.phase === "login" ? "LINEに接続しています" : "読み込んでいます"}</p>}
        </main>
      )}
      {s.toast && <div className="toast" role="status">{s.toast}</div>}
      {DEMO && <div className="demo">見本</div>}
    </div>
  );
}
