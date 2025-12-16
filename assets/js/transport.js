import { Storage } from "./storage.js";

const KEYS = {
  students: "te-students",
  buses: "te-buses",
  zones: "te-zones",
  lastImport: "te-last-import",
};

export function loadStudents(){
  return Storage.get(KEYS.students, []);
}
export function saveStudents(list){
  Storage.set(KEYS.students, list);
}

export function loadBuses(){
  return Storage.get(KEYS.buses, null);
}
export function saveBuses(list){
  Storage.set(KEYS.buses, list);
}
export function loadZones(){
  return Storage.get(KEYS.zones, null);
}
export function saveZones(list){
  Storage.set(KEYS.zones, list);
}

export async function ensureDefaults(){
  // Load defaults only if local not set.
  if(!loadBuses()){
    const res = await fetch("../data/buses.default.json", { cache: "no-store" });
    saveBuses(await res.json());
  }
  if(!loadZones()){
    const res = await fetch("../data/zones.default.json", { cache: "no-store" });
    saveZones(await res.json());
  }
}

export function computeZoneFromAddress(address, zones){
  const a = (address||"").toLowerCase();
  for(const z of zones){
    const patterns = Array.isArray(z.patrones) ? z.patrones : [];
    for(const p of patterns){
      if(!p) continue;
      const pp = String(p).toLowerCase().trim();
      if(pp && a.includes(pp)) return z.nombre;
    }
  }
  return "";
}

export function countBusLoads(students){
  const map = new Map();
  for(const s of students){
    const id = s.bus_id || "";
    if(!id) continue;
    map.set(id, (map.get(id)||0)+1);
  }
  return map;
}

export function autoAssignStudent(s, buses, zones, loadMap){
  const zone = s.zona || computeZoneFromAddress(s.domicilio, zones);
  s.zona = zone || s.zona || "";

  if(s.bus_id) return s;

  const candidates = buses
    .filter(b => Array.isArray(b.zonas) && zone && b.zonas.includes(zone));

  if(!candidates.length) return s;

  candidates.sort((a,b)=> (loadMap.get(a.id)||0) - (loadMap.get(b.id)||0));
  const chosen = candidates[0];
  s.bus_id = chosen.id;
  s.bus_nombre = chosen.nombre;
  s.recorrido = chosen.recorrido || "";
  return s;
}

export function nowISO(){
  return new Date().toISOString();
}

export function setLastImport(meta){
  Storage.set(KEYS.lastImport, meta);
}
export function getLastImport(){
  return Storage.get(KEYS.lastImport, null);
}
