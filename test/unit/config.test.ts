import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("ログイン用の関数のチャネルIDが、LIFF IDと同じチャネルを指す", () => {
  const liff = /^VITE_LIFF_ID=(\d+)-/m.exec(readFileSync(".env.production", "utf8"))?.[1];
  const fn = /LINE_CHANNEL_ID = "(\d+)"/.exec(readFileSync("supabase/functions/line-auth/index.ts", "utf8"))?.[1];
  expect(liff).toBeTruthy();
  expect(fn).toBe(liff);
});
