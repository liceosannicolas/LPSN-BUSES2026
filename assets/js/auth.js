import { Storage } from "./storage.js";

const SESSION_KEY = "te-session";
const USERS_KEY = "te-users"; // allow local override managed by admin

export function getSession(){
  return Storage.get(SESSION_KEY, null);
}

export function setSession(user){
  Storage.set(SESSION_KEY, { user, at: new Date().toISOString() });
}

export function clearSession(){
  Storage.del(SESSION_KEY);
}

export async function loadUsers(){
  // 1) local override
  const local = Storage.get(USERS_KEY, null);
  if(local && Array.isArray(local) && local.length) return local;

  // 2) default file
  const res = await fetch("../data/users.default.json", { cache: "no-store" });
  if(!res.ok) throw new Error("No se pudo cargar users.default.json");
  return await res.json();
}

export async function login(email, password){
  const users = await loadUsers();
  const e = (email||"").trim().toLowerCase();
  const p = (password||"").trim();
  const user = users.find(u => (u.email||"").toLowerCase() === e && String(u.password||"") === p);
  if(!user) return { ok:false, error:"Credenciales inválidas" };

  setSession({ email:user.email, role:user.role||"digitador", name:user.name||user.email });
  return { ok:true, user };
}

export function requireAuth(){
  const s = getSession();
  if(!s?.user) {
    window.location.href = "./login.html";
    return null;
  }
  return s.user;
}

export async function requireRole(roles){
  const u = requireAuth();
  if(!u) return null;
  if(Array.isArray(roles) && roles.length && !roles.includes(u.role)) {
    alert("No tienes permisos para acceder a esta sección.");
    window.location.href = "./dashboard.html";
    return null;
  }
  return u;
}

export function saveUsers(users){
  Storage.set(USERS_KEY, users);
}

export function getUsersLocal(){
  return Storage.get(USERS_KEY, null);
}
