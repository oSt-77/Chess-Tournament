// Keeps a TV or phone screen on. TVs without the wake lock get a tiny silent video, which stops most screen savers.
export function keepAwake(src = "vendor/awake.mp4") {
  let v = null; const lock = async () => { try { await navigator.wakeLock.request("screen"); return true; } catch (e) { return false; } };
  const video = () => { if (v) return; v = document.createElement("video"); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute("muted", ""); v.src = src; v.style.cssText = "position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none"; document.body.append(v); v.play().catch(() => {}); };
  lock().then(ok => { if (!ok || !/Android|iPhone|iPad|Windows|Mac OS|CrOS/.test(navigator.userAgent)) video(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { lock(); if (v) v.play().catch(() => {}); } });
}
