// Keeps a TV or phone screen on with the browser's own "wake lock". (An older version played a tiny blank video instead;
// some TV browsers offered to play it, so it's gone.) window.CTAWAKE says whether this screen agreed.
export function keepAwake() {
  const lock = async () => { try { const l = await navigator.wakeLock.request("screen"); window.CTAWAKE = true; l.addEventListener("release", () => { window.CTAWAKE = false; }); } catch (e) { window.CTAWAKE = false; } };
  lock(); document.addEventListener("visibilitychange", () => { if (!document.hidden) lock(); });
}
