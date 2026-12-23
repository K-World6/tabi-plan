// 自動テスト用の偽のLIFF。だれとしてログインするかは localStorage の fake-who で決める
const g = (k: string) => localStorage.getItem(k);
export default {
  async init() { if (g("fake-down")) throw new Error("Failed to fetch"); },
  isLoggedIn: () => !!g("fake-line"),
  getIDToken: () => g("fake-line"),
  login({ redirectUri }: { redirectUri: string }) {
    localStorage.setItem("fake-logins", String(+(g("fake-logins") ?? 0) + 1));
    if (!g("fake-refuse")) localStorage.setItem("fake-line", g("fake-who") ?? "");
    const u = new URL(redirectUri);
    u.searchParams.set("code", "x"); u.searchParams.set("liffClientId", "1");
    location.href = u.href;
  },
  logout() { localStorage.removeItem("fake-line"); },
  isApiAvailable: () => false,
  openWindow({ url, external }: { url: string; external: boolean }) { localStorage.setItem("fake-opened", `${external} ${url}`); },
};
