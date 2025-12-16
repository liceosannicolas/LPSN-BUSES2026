import { getSession, clearSession } from "./auth.js";
import "./app.js";

function computeBase(){
  const p = window.location.pathname;
  if(p.includes("/app/") || p.includes("/docs/") || p.includes("/tools/")) return "..";
  return ".";
}

async function inject(selector, url){
  const host = document.querySelector(selector);
  if(!host) return;
  const res = await fetch(url, { cache: "no-store" });
  host.innerHTML = await res.text();
}

function patchLinks(base){
  const routes = {
    home: `${base}/index.html`,
    panel: `${base}/app/dashboard.html`,
    assign: `${base}/app/dashboard.html#asignar`,
    buses: `${base}/app/dashboard.html#buses`,
    zones: `${base}/app/dashboard.html#zonas`,
    importer: `${base}/tools/importer.html`,
    readme: `${base}/docs/README.html`,
    login: `${base}/app/login.html`,
  };

  document.querySelectorAll("[data-href]").forEach(el=>{
    const key = el.getAttribute("data-href");
    const href = routes[key] || "#";
    el.setAttribute("href", href);
    if(el.tagName !== "A"){
      el.addEventListener("click", ()=> location.href = href);
    }
  });

  document.querySelectorAll("[data-src]").forEach(el=>{
    const src = el.getAttribute("data-src");
    el.setAttribute("src", `${base}/${src}`);
  });
}

function bindLogout(base){
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-logout]");
    if(!el) return;
    clearSession();
    location.href = `${base}/app/login.html`;
  });
}

function showUser(){
  const s = getSession();
  const u = s?.user;
  const el = document.querySelector("[data-user]");
  if(el) el.textContent = u ? `${u.name} (${u.role})` : "Sin sesión";
}

(async () => {
  const base = computeBase();
  await inject("#app-header", `${base}/partials/header.html`);
  await inject("#app-footer", `${base}/partials/footer.html`);
  patchLinks(base);
  bindLogout(base);
  showUser();
})();
