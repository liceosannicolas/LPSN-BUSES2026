import { Storage } from "./storage.js";

const KEYS = {
  theme: "te-theme",
  contrast: "te-contrast",
  font: "te-font",
};

export function applyPreferences(){
  const theme = Storage.get(KEYS.theme, "dark");
  const contrast = Storage.get(KEYS.contrast, "normal");
  const fs = Storage.get(KEYS.font, 16);

  document.documentElement.setAttribute("data-theme", theme);
  document.documentElement.setAttribute("data-contrast", contrast);
  document.documentElement.style.setProperty("--fs", `${fs}px`);
}

export function toggleTheme(){
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  Storage.set(KEYS.theme, next);
  applyPreferences();
}

export function toggleContrast(){
  const current = document.documentElement.getAttribute("data-contrast") || "normal";
  const next = current === "high" ? "normal" : "high";
  Storage.set(KEYS.contrast, next);
  applyPreferences();
}

export function fontBump(delta){
  const current = Number(Storage.get(KEYS.font, 16));
  const next = Math.max(13, Math.min(22, current + delta));
  Storage.set(KEYS.font, next);
  applyPreferences();
}

export function speakText(text){
  try{
    if(!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-CL";
    u.rate = 1.0;
    window.speechSynthesis.speak(u);
  }catch(e){
    console.warn("speech error", e);
  }
}

export function speakPage(){
  const main = document.querySelector("main") || document.body;
  const txt = main.innerText.replace(/\s+/g," ").trim();
  speakText(txt.slice(0, 6500));
}

export function bindToolbar(){
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if(!el) return;
    const act = el.getAttribute("data-action");
    if(act === "theme") toggleTheme();
    if(act === "contrast") toggleContrast();
    if(act === "fontPlus") fontBump(1);
    if(act === "fontMinus") fontBump(-1);
    if(act === "speak") speakPage();
  });
}

export function rippleify(){
  document.addEventListener("click",(e)=>{
    const btn = e.target.closest(".btn, .pill");
    if(!btn) return;
    const r = document.createElement("span");
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    r.style.width = r.style.height = size + "px";
    r.style.position = "absolute";
    r.style.borderRadius = "999px";
    r.style.opacity = "0.25";
    r.style.pointerEvents = "none";
    r.style.left = (e.clientX - rect.left - size/2) + "px";
    r.style.top = (e.clientY - rect.top - size/2) + "px";
    r.style.background = "currentColor";
    r.style.transform = "scale(0)";
    r.style.transition = "transform 450ms ease, opacity 650ms ease";
    btn.appendChild(r);
    requestAnimationFrame(()=>{ r.style.transform = "scale(1)"; r.style.opacity = "0"; });
    setTimeout(()=>r.remove(), 700);
  });
}

export function registerSW(){
  if(!("serviceWorker" in navigator)) return;
  const p = window.location.pathname;
  const base = (p.includes("/app/") || p.includes("/docs/") || p.includes("/tools/")) ? "../" : "./";
  window.addEventListener("load", async () => {
    try{
      await navigator.serviceWorker.register(base + "service-worker.js");
    }catch(e){
      console.warn("SW register failed", e);
    }
  });
}

applyPreferences();
bindToolbar();
rippleify();
registerSW();
