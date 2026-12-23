import { ls } from "./lib/store";

export interface Theme { name: string; light: boolean; v: Record<string, string> }
export const THEMES: Record<string, Theme> = {
  "a": {
    "name": "夜明けの藍",
    "light": false,
    "v": {
      "base": "#0c1729",
      "ink": "#ffffff",
      "sub": "#d5deeb",
      "card": "rgba(18,34,60,.66)",
      "soft": "rgba(255,255,255,.13)",
      "edge": "rgba(190,210,240,.30)",
      "acc": "#f6c3a0",
      "accInk": "#2c1a10",
      "plate": "#f3efe9",
      "plInk": "#1c2b45",
      "sat": "#1f5fa8",
      "sun": "#b3322b",
      "bar": "rgba(12,23,41,.86)",
      "scrim": "linear-gradient(180deg,rgba(8,16,32,.45),rgba(8,16,32,.18) 40%,rgba(8,16,32,.4))"
    }
  },
  "b": {
    "name": "海辺の昼",
    "light": true,
    "v": {
      "base": "#d9e9f0",
      "ink": "#12293a",
      "sub": "#3b5263",
      "card": "rgba(255,255,255,.80)",
      "soft": "rgba(18,60,90,.10)",
      "edge": "rgba(255,255,255,.95)",
      "acc": "#0a567f",
      "accInk": "#ffffff",
      "plate": "#0f5278",
      "plInk": "#ffffff",
      "sat": "#ffffff",
      "sun": "#ffffff",
      "bar": "rgba(255,255,255,.92)",
      "scrim": "linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,.22))"
    }
  },
  "c": {
    "name": "夕暮れの茜",
    "light": false,
    "v": {
      "base": "#1d1216",
      "ink": "#ffffff",
      "sub": "#ecdcd6",
      "card": "rgba(48,25,30,.68)",
      "soft": "rgba(255,255,255,.13)",
      "edge": "rgba(255,208,186,.30)",
      "acc": "#ffb59a",
      "accInk": "#35130c",
      "plate": "#f7ede4",
      "plInk": "#3a2023",
      "sat": "#1f5fa8",
      "sun": "#b3322b",
      "bar": "rgba(29,18,22,.88)",
      "scrim": "linear-gradient(180deg,rgba(24,12,16,.45),rgba(24,12,16,.16) 40%,rgba(24,12,16,.4))"
    }
  },
  "d": {
    "name": "雪の朝",
    "light": true,
    "v": {
      "base": "#e4eaee",
      "ink": "#1f2a33",
      "sub": "#475560",
      "card": "rgba(255,255,255,.80)",
      "soft": "rgba(31,42,51,.09)",
      "edge": "rgba(255,255,255,.95)",
      "acc": "#962a2c",
      "accInk": "#ffffff",
      "plate": "#962a2c",
      "plInk": "#ffffff",
      "sat": "#ffffff",
      "sun": "#ffffff",
      "bar": "rgba(255,255,255,.92)",
      "scrim": "linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,.22))"
    }
  },
  "e": {
    "name": "星降る夜",
    "light": false,
    "v": {
      "base": "#0a0b10",
      "ink": "#ffffff",
      "sub": "#d3d7e0",
      "card": "rgba(24,27,37,.68)",
      "soft": "rgba(255,255,255,.13)",
      "edge": "rgba(214,222,240,.26)",
      "acc": "#f1e2a9",
      "accInk": "#221e10",
      "plate": "#eceff5",
      "plInk": "#1c212e",
      "sat": "#1f5fa8",
      "sun": "#b3322b",
      "bar": "rgba(12,13,19,.88)",
      "scrim": "linear-gradient(180deg,rgba(6,7,11,.3),rgba(6,7,11,.12) 40%,rgba(6,7,11,.35))"
    }
  },
  "f": {
    "name": "春の桜",
    "light": true,
    "v": {
      "base": "#f3dce1",
      "ink": "#38202a",
      "sub": "#664552",
      "card": "rgba(255,255,255,.80)",
      "soft": "rgba(90,30,55,.10)",
      "edge": "rgba(255,255,255,.95)",
      "acc": "#9c3760",
      "accInk": "#ffffff",
      "plate": "#9c3760",
      "plInk": "#ffffff",
      "sat": "#ffffff",
      "sun": "#ffffff",
      "bar": "rgba(255,255,255,.92)",
      "scrim": "linear-gradient(180deg,rgba(255,255,255,.42),rgba(255,255,255,.22))"
    }
  }
};
export const DEFAULT_THEME = "a";
export const themeId = () => { const t = ls.get("theme"); return t && THEMES[t] ? t : DEFAULT_THEME; };
export const bgUrl = (id: string) => new URL(`./bg/${id}.jpg`, document.baseURI).href;
/** 指定した要素だけにテーマの色を当てる(選択画面の見本にも使う) */
export const themeVars = (id: string): Record<string, string> =>
  Object.fromEntries([...Object.entries(THEMES[id].v).map(([k, v]) => ["--" + k, v]), ["--bg", `url("${bgUrl(id)}")`]]);
export function applyTheme(id: string) {
  const el = document.documentElement;
  for (const [k, v] of Object.entries(themeVars(id))) el.style.setProperty(k, v);
  el.dataset.light = String(THEMES[id].light);
  el.style.colorScheme = THEMES[id].light ? "light" : "dark";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEMES[id].v.base);
}
export function chooseTheme(id: string) { ls.set("theme", id); applyTheme(id); }
