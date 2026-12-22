"use strict";
/* Day or night. Loaded in <head> so that the page never flashes the wrong one.
   The choice is kept in this browser: "device" (follow its light or dark setting), "day", "night", or "clock" (day from 7:00 to 19:00). */
const THEME = (() => {
  const DAWN = 7, DUSK = 19, KEY = "bc2.theme", MODES = ["device", "day", "night", "clock"], dark = matchMedia("(prefers-color-scheme: dark)");
  let mode = "device", isNight = null; const heard = [];
  const read = () => { try { const m = JSON.parse(localStorage.getItem(KEY)); return MODES.includes(m) ? m : "device"; } catch { return "device"; } };
  const want = () => { const h = new Date().getHours(); return mode === "clock" ? h < DAWN || h >= DUSK : mode === "device" ? dark.matches : mode === "night"; };
  function apply() {
    const n = want(); if (n === isNight) return;
    const first = isNight === null; isNight = n;
    document.documentElement.dataset.theme = n ? "night" : "day";
    document.querySelector("meta[name=theme-color]").content = n ? "#0e152c" : "#e6e9ea";
    if (!first) heard.forEach(f => f());
  }
  mode = read(); apply();
  dark.addEventListener("change", apply);
  setInterval(apply, 20000);                                                                  // the clock may pass dawn or dusk while the page is open
  document.addEventListener("visibilitychange", apply); window.addEventListener("pageshow", apply);   // or while the device was asleep
  window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) { mode = read(); apply(); } });
  return {
    get night() { return isNight; }, get mode() { return mode; }, DAWN, DUSK,
    set(m) { mode = MODES.includes(m) ? m : "device"; try { localStorage.setItem(KEY, JSON.stringify(mode)); } catch {} apply(); },
    onchange(f) { heard.push(f); },
  };
})();
