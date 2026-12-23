import { demoBackend, ME } from "./lib/backend-demo";
import { refresh, set, toast, setBackend, setPersist } from "./lib/store";
export const DEMO = true;
export async function start() {
  setPersist(false);
  setBackend(demoBackend());
  set({ me: ME, myName: "はる", admin: true });
  await refresh();
  set({ phase: "ready" });
}
export const boot = start;
export const openInBrowser = async () => toast("本番では、Safariなどのブラウザで開きます");
