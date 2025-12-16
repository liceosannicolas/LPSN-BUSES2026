import "./app.js";
import { requireAuth, requireRole, loadUsers, saveUsers, getUsersLocal } from "./auth.js";
import { Storage } from "./storage.js";
import {
  ensureDefaults, loadStudents, saveStudents,
  loadBuses, saveBuses, loadZones, saveZones,
  computeZoneFromAddress, countBusLoads, autoAssignStudent,
  nowISO
} from "./transport.js";

const elStatus = document.querySelector("#status");

const elFile = document.querySelector("#fileImport");
const elLoadSample = document.querySelector("#btnLoadSample");
const elAuto = document.querySelector("#btnAutoAssign");
const elExport = document.querySelector("#btnExport");
const elReset = document.querySelector("#btnReset");

const elQ = document.querySelector("#q");
const elFilterBus = document.querySelector("#filterBus");
const elFilterZone = document.querySelector("#filterZone");
const elGrid = document.querySelector("#studentsGrid");
const elFooter = document.querySelector("#studentsFooter");

const elKStudents = document.querySelector("#kStudents");
const elKAssigned = document.querySelector("#kAssigned");
const elKBuses = document.querySelector("#kBuses");
const elKZones = document.querySelector("#kZones");

const elBusName = document.querySelector("#busName");
const elBusRoute = document.querySelector("#busRoute");
const elBusZones = document.querySelector("#busZones");
const elBusCupo = document.querySelector("#busCupo");
const elBtnAddBus = document.querySelector("#btnAddBus");
const elBusTable = document.querySelector("#busTable tbody");

const elZoneName = document.querySelector("#zoneName");
const elZonePatterns = document.querySelector("#zonePatterns");
const elBtnAddZone = document.querySelector("#btnAddZone");
const elZoneTable = document.querySelector("#zoneTable tbody");

const elUsersBlock = document.querySelector("#usersBlock");

function status(msg, kind="info"){
  elStatus.classList.toggle("danger", kind==="danger");
  elStatus.textContent = "Estado: " + msg;
}

function uid(prefix){
  return prefix + "-" + Math.random().toString(16).slice(2,10);
}

function normEmail(x){ return String(x||"").trim().toLowerCase(); }

function parseWorkbook(wb){
  const getSheetJson = (name) => {
    const ws = wb.Sheets[name];
    if(!ws) return null;
    return XLSX.utils.sheet_to_json(ws, { defval:"" });
  };

  const datos = getSheetJson("datos");
  const formulario = getSheetJson("formulario");

  if(Array.isArray(datos) && Array.isArray(formulario)){
    const mapDatos = new Map();
    for(const r of datos){
      const email = normEmail(r["Correos Institucionales"] || r["Correo"] || r["email"]);
      if(!email) continue;
      mapDatos.set(email, {
        RUN: String(r["RUN"]||"").trim(),
        Nombre: String(r["Nombre Completo"]||"").trim(),
        Curso: String(r["CURSO 2025"]||"").trim()
      });
    }

    const bestByEmail = new Map();
    for(const r of formulario){
      const email = normEmail(r["Dirección de correo electrónico"] || r["Dirección de correo electronico"] || r["email"]);
      if(!email) continue;

      const ts = r["Marca temporal"] ? new Date(r["Marca temporal"]).getTime() : 0;
      const prev = bestByEmail.get(email);
      if(prev && prev._ts >= ts) continue;

      const nombreForm = `${r["Nombres del Estudiante"]||""} ${r["Apellido Paterno"]||""} ${r["Apellido Materno"]||""}`.replace(/\s+/g," ").trim();
      const dom = String(r["Domicilio estudiante "]||r["Domicilio estudiante"]||"").trim();
      const comuna = String(r["Comuna de residencia"]||"").trim();

      const d = mapDatos.get(email) || {};
      const nombre = (d.Nombre && d.Nombre.length>0) ? d.Nombre : nombreForm;

      bestByEmail.set(email, {
        email,
        run: d.RUN || "",
        nombre,
        curso_2025: d.Curso || "",
        domicilio: dom,
        comuna,
        zona: "",
        bus_id: "",
        bus_nombre: "",
        recorrido: "",
        asignado_por: "",
        asignado_en: "",
        _ts: ts
      });
    }

    const list = Array.from(bestByEmail.values()).map(x => {
      const { _ts, ...rest } = x;
      return rest;
    });
    return list.sort((a,b)=> (a.nombre||"").localeCompare(b.nombre||""));
  }

  // Fallback: first sheet
  const firstName = wb.SheetNames?.[0];
  if(firstName){
    const ws = wb.Sheets[firstName];
    const rows = XLSX.utils.sheet_to_json(ws, { defval:"" });
    return rows.map(r => ({
      email: normEmail(r.email || r.Email || r.Correo || r["Correo institucional"] || ""),
      run: String(r.run || r.RUN || r.RUT || "").trim(),
      nombre: String(r.nombre || r.Nombre || r["Nombre Completo"] || "").trim(),
      curso_2025: String(r.curso || r["Curso"] || "").trim(),
      domicilio: String(r.domicilio || r["Domicilio"] || "").trim(),
      comuna: String(r.comuna || r["Comuna"] || "").trim(),
      zona:"",
      bus_id:"",
      bus_nombre:"",
      recorrido:"",
      asignado_por:"",
      asignado_en:""
    })).filter(x=>x.email || x.nombre);
  }

  return [];
}

function setKPIs(students, buses, zones){
  const assigned = students.filter(s=>s.bus_id).length;
  elKStudents.textContent = students.length;
  elKAssigned.textContent = assigned;
  elKBuses.textContent = buses.length;
  elKZones.textContent = zones.length;
}

function getFilters(){
  return {
    q: (elQ.value||"").toLowerCase().trim(),
    bus: elFilterBus.value,
    zone: elFilterZone.value
  };
}

function escapeHtml(s){
  return String(s||"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
}

function renderFilterOptions(buses, zones){
  elFilterBus.innerHTML = `<option value="">🚌 Todos los buses</option>` +
    buses.map(b=>`<option value="${escapeHtml(b.id)}">${escapeHtml(b.nombre)}</option>`).join("");

  elFilterZone.innerHTML = `<option value="">🗺️ Todas las zonas</option>` +
    zones.map(z=>`<option value="${escapeHtml(z.nombre)}">${escapeHtml(z.nombre)}</option>`).join("");
}

function renderStudents(students, buses, zones){
  const { q, bus, zone } = getFilters();

  const filtered = students.filter(s=>{
    const blob = `${s.email} ${s.run} ${s.nombre} ${s.curso_2025} ${s.domicilio} ${s.comuna} ${s.zona} ${s.bus_nombre}`.toLowerCase();
    if(q && !blob.includes(q)) return false;
    if(bus && (s.bus_id||"") !== bus) return false;
    if(zone && (s.zona||"") !== zone) return false;
    return true;
  });

  const busOptions = [`<option value="">(sin asignar)</option>`].concat(
    buses.map(b=>`<option value="${escapeHtml(b.id)}">${escapeHtml(b.nombre)} — ${escapeHtml(b.recorrido||"")}</option>`)
  ).join("");

  elGrid.innerHTML = "";

  filtered.slice(0, 450).forEach((s, idx)=>{
    const card = document.createElement("div");
    card.className = "card";
    card.style.gridColumn = "span 6";
    card.setAttribute("data-email", s.email || "");

    const zonaSugerida = s.zona || computeZoneFromAddress(s.domicilio, zones);

    card.innerHTML = `
      <h3>🧑‍🎓 ${escapeHtml(s.nombre || "(sin nombre)")}</h3>
      <p>${escapeHtml(s.curso_2025 || "")} • ${escapeHtml(s.run || "")}</p>
      <div class="spacer"></div>

      <div class="small">Domicilio</div>
      <div class="small">${escapeHtml(s.domicilio || "")} — ${escapeHtml(s.comuna || "")}</div>

      <div class="spacer"></div>

      <div class="row">
        <div style="flex:1 1 160px">
          <div class="small">Zona</div>
          <input class="input" data-zone="${idx}" value="${escapeHtml(s.zona || zonaSugerida || "")}" placeholder="Ej: Chillán Centro">
          <div class="small">Sugerida: ${escapeHtml(zonaSugerida || "(sin sugerencia)")}</div>
        </div>
        <div style="flex:1 1 220px">
          <div class="small">Bus</div>
          <select class="input" data-bus="${idx}">
            ${busOptions}
          </select>
          <div class="small" data-recorrido>${escapeHtml(s.recorrido||"")}</div>
        </div>
      </div>

      <div class="spacer"></div>

      <div class="row">
        <button class="btn" data-auto="${idx}">🤖 Sugerir bus</button>
        <button class="btn primary" data-save="${idx}">✅ Guardar</button>
      </div>

      <div class="spacer"></div>
      <div class="small">Email: ${escapeHtml(s.email||"")}</div>
      <div class="small">Última asignación: ${escapeHtml(s.asignado_en||"—")}</div>
    `;

    elGrid.appendChild(card);

    // set selected bus
    const sel = card.querySelector(`[data-bus="${idx}"]`);
    sel.value = s.bus_id || "";

    // small animation on mount
    if(window.anime){
      anime({ targets: card, opacity:[0,1], translateY:[10,0], duration: 420, easing: "easeOutQuad", delay: Math.min(180, idx*8) });
    }
  });

  elFooter.textContent = `Mostrando ${filtered.length} estudiante(s). (Vista limitada a 450 por rendimiento)`;
}

function renderBuses(buses){
  elBusTable.innerHTML = "";
  buses.forEach((b, i)=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <strong>${escapeHtml(b.nombre)}</strong>
        <div class="small">${escapeHtml(b.recorrido||"")}</div>
        <div class="small">ID: ${escapeHtml(b.id)}</div>
      </td>
      <td class="small">${escapeHtml((b.zonas||[]).join(", "))}</td>
      <td><button class="btn danger" data-delbus="${escapeHtml(b.id)}">🗑️</button></td>
    `;
    elBusTable.appendChild(tr);
  });
}

function renderZones(zones){
  elZoneTable.innerHTML = "";
  zones.forEach((z)=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <strong>${escapeHtml(z.nombre)}</strong>
        <div class="small">ID: ${escapeHtml(z.id)}</div>
      </td>
      <td class="small">${escapeHtml((z.patrones||[]).join(", "))}</td>
      <td><button class="btn danger" data-delzone="${escapeHtml(z.id)}">🗑️</button></td>
    `;
    elZoneTable.appendChild(tr);
  });
}

function exportXLSX(students, buses, zones){
  const sheetAsign = students.map(s=>({
    email: s.email,
    run: s.run,
    nombre: s.nombre,
    curso_2025: s.curso_2025,
    domicilio: s.domicilio,
    comuna: s.comuna,
    zona: s.zona || "",
    bus_id: s.bus_id || "",
    bus_nombre: s.bus_nombre || "",
    recorrido: s.recorrido || "",
    asignado_por: s.asignado_por || "",
    asignado_en: s.asignado_en || ""
  }));

  const sheetBuses = buses.map(b=>({
    id: b.id, nombre: b.nombre, recorrido: b.recorrido || "", zonas: (b.zonas||[]).join(" | "), cupo: b.cupo ?? ""
  }));

  const sheetZones = zones.map(z=>({
    id: z.id, nombre: z.nombre, patrones: (z.patrones||[]).join(" | ")
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetAsign), "Asignaciones");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetBuses), "Buses");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetZones), "Zonas");

  const stamp = new Date().toISOString().slice(0,10).replaceAll("-","");
  XLSX.writeFile(wb, `TransporteEscolar_Asignaciones_${stamp}.xlsx`);
}

function resetLocal(){
  const keys = ["te-students","te-buses","te-zones","te-last-import","te-users"];
  for(const k of keys) localStorage.removeItem(k);
  location.reload();
}

function loadSample(){
  return fetch("../data/students.sample.json", { cache:"no-store" }).then(r=>r.json());
}

function syncBusFieldsToStudent(s, buses){
  const b = buses.find(x=>x.id===s.bus_id);
  if(!b){
    s.bus_nombre = "";
    s.recorrido = "";
    return;
  }
  s.bus_nombre = b.nombre || "";
  s.recorrido = b.recorrido || "";
}

function applyAutoAssignAll(students, buses, zones, currentUser){
  const loadMap = countBusLoads(students);
  for(const s of students){
    autoAssignStudent(s, buses, zones, loadMap);
    syncBusFieldsToStudent(s, buses);
    if(s.bus_id && !s.asignado_en){
      s.asignado_por = currentUser.email;
      s.asignado_en = nowISO();
    }
    // update loads progressively
    if(s.bus_id) loadMap.set(s.bus_id, (loadMap.get(s.bus_id)||0)+1);
  }
}

function renderUsersAdmin(users, current){
  const local = getUsersLocal();
  const isLocal = !!local;
  const rows = users.map((u, idx)=>`
    <tr>
      <td><strong>${escapeHtml(u.email)}</strong><div class="small">${escapeHtml(u.role||"digitador")}</div></td>
      <td><div class="small">${escapeHtml(u.name||"")}</div></td>
      <td><button class="btn danger" data-deluser="${idx}">🗑️</button></td>
    </tr>
  `).join("");

  elUsersBlock.innerHTML = `
    <div class="row" style="align-items:flex-end">
      <div style="flex:1 1 240px">
        <div class="small">Email</div>
        <input class="input" id="newUserEmail" placeholder="usuario@liceosannicolas.cl">
      </div>
      <div style="flex:1 1 160px">
        <div class="small">Nombre</div>
        <input class="input" id="newUserName" placeholder="Nombre">
      </div>
      <div style="flex:1 1 160px">
        <div class="small">Rol</div>
        <select class="input" id="newUserRole">
          <option value="digitador">digitador</option>
          <option value="admin">admin</option>
        </select>
      </div>
      <div style="flex:1 1 180px">
        <div class="small">Clave</div>
        <input class="input" id="newUserPass" value="Buses2026">
      </div>
      <div style="flex:0 0 auto">
        <button class="btn primary" id="btnAddUser">➕ Agregar</button>
      </div>
      <div style="flex:0 0 auto">
        <button class="btn" id="btnResetUsers">♻️ Volver a default</button>
      </div>
    </div>

    <div class="spacer"></div>

    <table class="table">
      <thead><tr><th>Usuario</th><th>Nombre</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>

    <div class="spacer"></div>
    <div class="small">${isLocal ? "Lista de usuarios personalizada (local)." : "Usando lista default (archivo)."} </div>
  `;

  document.querySelector("#btnAddUser").addEventListener("click", ()=>{
    const email = normEmail(document.querySelector("#newUserEmail").value);
    const name = String(document.querySelector("#newUserName").value||"").trim();
    const role = document.querySelector("#newUserRole").value;
    const pass = String(document.querySelector("#newUserPass").value||"").trim();

    if(!email || !pass) return alert("Completa email y clave.");
    if(users.some(x=>normEmail(x.email)===email)) return alert("Ese usuario ya existe.");

    users.push({ email, password: pass, role, name });
    saveUsers(users);
    location.reload();
  });

  document.querySelector("#btnResetUsers").addEventListener("click", ()=>{
    localStorage.removeItem("te-users");
    location.reload();
  });

  elUsersBlock.querySelectorAll("[data-deluser]").forEach(btn=>{
    btn.addEventListener("click", ()=>{
      const idx = Number(btn.getAttribute("data-deluser"));
      users.splice(idx,1);
      saveUsers(users);
      location.reload();
    });
  });
}

(async function main(){
  const currentUser = requireAuth();
  await ensureDefaults();

  let students = loadStudents();
  let buses = loadBuses() || [];
  let zones = loadZones() || [];

  // KPIs and selects
  renderFilterOptions(buses, zones);
  setKPIs(students, buses, zones);
  renderBuses(buses);
  renderZones(zones);
  renderStudents(students, buses, zones);

  // Admin users block
  if(currentUser.role === "admin"){
    const users = await loadUsers();
    renderUsersAdmin(users, currentUser);
  } else {
    elUsersBlock.classList.add("danger");
    elUsersBlock.textContent = "Solo el rol admin puede administrar usuarios en este dispositivo.";
  }

  elQ.addEventListener("input", ()=> renderStudents(students, buses, zones));
  elFilterBus.addEventListener("change", ()=> renderStudents(students, buses, zones));
  elFilterZone.addEventListener("change", ()=> renderStudents(students, buses, zones));

  // Import xlsx
  elFile.addEventListener("change", async ()=>{
    const file = elFile.files?.[0];
    if(!file) return;
    status("Importando Excel…");
    try{
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type:"array" });
      students = parseWorkbook(wb);
      saveStudents(students);
      status(`Importación OK: ${students.length} estudiante(s).`);
      setKPIs(students, buses, zones);
      renderStudents(students, buses, zones);
    }catch(e){
      console.error(e);
      status("Error leyendo Excel. Revisa formato/archivo.", "danger");
    }
  });

  elLoadSample.addEventListener("click", async ()=>{
    const sample = await fetch("../data/students.sample.json", { cache:"no-store" }).then(r=>r.json());
    students = sample;
    saveStudents(students);
    status("Demo cargada (25).");
    setKPIs(students, buses, zones);
    renderStudents(students, buses, zones);
  });

  elAuto.addEventListener("click", ()=>{
    if(!students.length) return alert("Primero importa la nómina.");
    applyAutoAssignAll(students, buses, zones, currentUser);
    saveStudents(students);
    status("Autoasignación aplicada. Revisa y guarda ajustes manuales.");
    setKPIs(students, buses, zones);
    renderStudents(students, buses, zones);
  });

  elExport.addEventListener("click", ()=>{
    if(!students.length) return alert("No hay estudiantes cargados.");
    exportXLSX(students, buses, zones);
  });

  elReset.addEventListener("click", ()=>{
    if(confirm("Esto borrará datos locales (estudiantes/buses/zonas/usuarios locales). ¿Continuar?")){
      resetLocal();
    }
  });

  // Add bus
  elBtnAddBus.addEventListener("click", ()=>{
    const nombre = String(elBusName.value||"").trim();
    const recorrido = String(elBusRoute.value||"").trim();
    const zonasStr = String(elBusZones.value||"").trim();
    const cupo = elBusCupo.value ? Number(elBusCupo.value) : null;
    if(!nombre) return alert("Escribe nombre de bus.");

    const zonasList = zonasStr ? zonasStr.split(",").map(x=>x.trim()).filter(Boolean) : [];
    const id = uid("bus");
    buses.push({ id, nombre, recorrido, zonas: zonasList, cupo });
    saveBuses(buses);

    elBusName.value = "";
    elBusRoute.value = "";
    elBusZones.value = "";
    elBusCupo.value = "";

    renderFilterOptions(buses, zones);
    renderBuses(buses);
    setKPIs(students, buses, zones);
    status("Bus agregado.");
  });

  // Delete bus
  document.addEventListener("click", (e)=>{
    const btn = e.target.closest("[data-delbus]");
    if(!btn) return;
    const id = btn.getAttribute("data-delbus");
    if(!confirm("¿Eliminar bus?")) return;
    buses = buses.filter(b=>b.id!==id);
    saveBuses(buses);

    // Remove assignments referencing this bus
    for(const s of students){
      if(s.bus_id === id){
        s.bus_id = "";
        s.bus_nombre = "";
        s.recorrido = "";
      }
    }
    saveStudents(students);

    renderFilterOptions(buses, zones);
    renderBuses(buses);
    setKPIs(students, buses, zones);
    renderStudents(students, buses, zones);
    status("Bus eliminado.");
  });

  // Add zone
  elBtnAddZone.addEventListener("click", ()=>{
    const nombre = String(elZoneName.value||"").trim();
    const patterns = String(elZonePatterns.value||"").trim();
    if(!nombre) return alert("Escribe nombre de zona.");

    const pat = patterns ? patterns.split(",").map(x=>x.trim()).filter(Boolean) : [];
    zones.push({ id: uid("z"), nombre, patrones: pat });
    saveZones(zones);

    elZoneName.value = "";
    elZonePatterns.value = "";

    renderFilterOptions(buses, zones);
    renderZones(zones);
    setKPIs(students, buses, zones);
    status("Zona agregada.");
  });

  // Delete zone
  document.addEventListener("click", (e)=>{
    const btn = e.target.closest("[data-delzone]");
    if(!btn) return;
    const id = btn.getAttribute("data-delzone");
    if(!confirm("¿Eliminar zona?")) return;
    const z = zones.find(x=>x.id===id);
    zones = zones.filter(x=>x.id!==id);
    saveZones(zones);

    // Remove zone values matching deleted zone name
    if(z){
      for(const s of students){
        if(s.zona === z.nombre) s.zona = "";
      }
      saveStudents(students);
    }

    renderFilterOptions(buses, zones);
    renderZones(zones);
    setKPIs(students, buses, zones);
    renderStudents(students, buses, zones);
    status("Zona eliminada.");
  });

  // Student events: save / auto on dynamic cards
  document.addEventListener("click", (e)=>{
    const btnSave = e.target.closest("[data-save]");
    const btnAuto = e.target.closest("[data-auto]");
    if(!btnSave && !btnAuto) return;

    const card = e.target.closest(".card");
    if(!card) return;

    const email = (card.getAttribute("data-email") || "").trim().toLowerCase();
    const st = students.find(x => (x.email||"").toLowerCase() === email);
    if(!st) return;

    const idx = Number((btnSave || btnAuto).getAttribute(btnSave ? "data-save" : "data-auto"));
    const zoneInput = card.querySelector(`[data-zone="${idx}"]`);
    const busSelect = card.querySelector(`[data-bus="${idx}"]`);
    const recEl = card.querySelector("[data-recorrido]");

    if(!zoneInput || !busSelect) return;

    if(btnAuto){
      const loadMap = countBusLoads(students);
      st.zona = String(zoneInput.value||"").trim();
      autoAssignStudent(st, buses, zones, loadMap);
      syncBusFieldsToStudent(st, buses);

      zoneInput.value = st.zona || "";
      busSelect.value = st.bus_id || "";
      if(recEl) recEl.textContent = st.recorrido || "";
      status("Sugerencia aplicada (revisa y guarda).");
      return;
    }

    // Save
    st.zona = String(zoneInput.value||"").trim();
    st.bus_id = String(busSelect.value||"").trim();

    syncBusFieldsToStudent(st, buses);
    if(st.bus_id){
      st.asignado_por = currentUser.email;
      st.asignado_en = nowISO();
    } else {
      st.asignado_por = "";
      st.asignado_en = "";
      st.bus_nombre = "";
      st.recorrido = "";
    }

    saveStudents(students);
    setKPIs(students, buses, zones);

    if(window.anime){
      anime({ targets: card, scale:[1,1.02,1], duration: 420, easing:"easeOutQuad" });
    }
    status("Asignación guardada.");
    renderStudents(students, buses, zones);
  });

  status("Listo.");
})();
