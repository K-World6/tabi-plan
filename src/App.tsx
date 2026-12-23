import { useEffect, useState } from "react";
import { boot, DEMO } from "#entry";
import { APP_NAME } from "./config";
import { useStore } from "./lib/store";
import { ListScreen } from "./screens/List";
import { MyPage } from "./screens/MyPage";
import { TripScreen, type Tab } from "./screens/Trip";

type Route = { name: "list" } | { name: "me" } | { name: "trip"; id: string; tab: Tab };
function parse(): Route {
  const [, a, id, tab] = location.hash.split("/");
  if (location.hash.startsWith("#/me")) return { name: "me" };
  if (a === "trip" && id) return { name: "trip", id, tab: (["plan", "wish", "todo", "cost"].includes(tab) ? tab : "plan") as Tab };
  return { name: "list" };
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
          {r.name === "me" ? <MyPage /> : r.name === "trip" ? <TripScreen key={r.id} id={r.id} tab={r.tab} /> : <ListScreen />}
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
