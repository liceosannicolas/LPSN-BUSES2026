# Transporte Escolar — Sitio (GitHub Pages)

MVP para gestionar asignaciones de transporte escolar en navegador:

- Importar nómina desde Excel (XLSX)
- Administrar zonas (patrones) y catálogo de buses
- Asignar bus por estudiante (manual y sugerencia automática por zona)
- Exportar Excel con asignaciones

## Acceso (digitadores)
Usuarios preconfigurados (clave común): `Buses2026`

- belenacuna@liceosannicolas.cl
- franciscopinto@liceosannicolas.cl (admin local)
- echeverri@liceosannicolas.cl

## Seguridad
Si vas a trabajar con datos reales (nombres, RUN, direcciones), usa repositorio **privado** o hosting interno.
Los datos se guardan localmente en el navegador (localStorage).

## Cómo usar
1. Abre `tools/importer.html` e importa el Excel.
2. Envia al panel (botón 🚀) o descarga `students.json`.
3. Abre `app/login.html` e ingresa.
4. Configura Zonas/Buses y asigna.
5. Exporta Excel desde el Panel.

