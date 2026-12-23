/** ブラウザでは前の版が端末に残るので、新しい版が届いたら読み直す。入力の途中なら、終わるまで待つ */
export function bindUpdate() {
  const sw = navigator.serviceWorker;
  if (!sw?.controller) return; // 初めて開いた時と、LINEの中(前の版が残らない)
  let fresh = false;
  const go = () => {
    if (fresh && !document.querySelector(".sheet") && !document.activeElement?.matches("input,textarea,select")) location.reload();
  };
  sw.addEventListener("controllerchange", () => { fresh = true; go(); });
  setInterval(go, 1500);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void sw.getRegistration().then((r) => r?.update()).catch(() => {});
  });
}
