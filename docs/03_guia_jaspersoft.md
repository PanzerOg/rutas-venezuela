# Guía de Instalación y Configuración de Jaspersoft Studio — Rutas Venezuela

Esta guía explica cómo instalar **TIBCO Jaspersoft Studio**, conectarlo con la base de datos PostgreSQL de **Rutas Venezuela** en Docker, y montar/visualizar los reportes `.jrxml` (empezando por el Reporte Estratégico del Módulo 1: [`01_m1_inventario_patrimonial.jrxml`](../reports/01_m1_inventario_patrimonial.jrxml)).

---

## 1. Requisitos Previos

1. **Java JDK 11, 17 o 21** instalado en tu equipo (en esta máquina ya se detectó JDK 22 en `D:\Java\openjdk-22.0.1_windows-x64_bin\`).
2. **Base de datos PostgreSQL levantada en Docker** (`docker compose up -d` en `rutas-venezuela/`), escuchando en `localhost:5432` con la base `rutas_venezuela_db`.

---

## 2. Descarga e Instalación de Jaspersoft Studio

1. Ingresa al sitio oficial de Jaspersoft Community (`https://community.jaspersoft.com/download-jaspersoft/community-edition/`).
2. Descarga **Jaspersoft Studio Community Edition** (versión `6.20.x` o `6.21.x` para Windows x64, instalador `.exe` o paquete `.zip`).
3. Ejecuta el instalador con las opciones por defecto. Al abrirlo por primera vez, selecciona un directorio de *Workspace* vacío (por ejemplo, `C:\Users\<TuUsuario>\JaspersoftWorkspace`).

---

## 3. Configuración del Driver JDBC y Data Adapter de PostgreSQL

1. En Jaspersoft Studio, abre el panel **Repository Explorer** (arriba a la izquierda).
2. Haz clic derecho sobre **Data Adapters** → **Create Data Adapter**.
3. Selecciona **Database JDBC Connection** y presiona **Next**.
4. Configura exactamente estos valores (tomados de `.env.example` / `02_m1_privilegios.sql`):
   - **Name:** `RutasVenezuela_PostgreSQL`
   - **JDBC Driver:** `org.postgresql.Driver` (en el desplegable aparece como `PostgreSQL (org.postgresql.Driver)`).
   - **JDBC Url:** `jdbc:postgresql://127.0.0.1:5432/rutas_venezuela_db` *(también funciona `localhost`, pero `127.0.0.1` evita conflictos IPv6/IPv4 con Docker Desktop en Windows)*
   - **Username:** `usr_reportes` *(cuenta dedicada de solo lectura sobre vistas estratégicas)* o `admin_rutas`
   - **Password:** `rutas_reportes_2026` *(o `rutas_dev_password_2026` si usas `admin_rutas`)*
5. *(Solo si Jaspersoft Studio indica que falta el `.jar` del driver)*:
   - Descarga `postgresql-42.7.x.jar` desde `https://jdbc.postgresql.org/download/`.
   - En la misma ventana del Data Adapter, ve a la pestaña **Driver Classpath** → **Add** y selecciona ese `.jar`.
6. Haz clic en **Test**. Debe mostrar **Successful**.
7. Haz clic en **Finish**.

---

## 4. Montaje y Ejecución del Reporte del Módulo 1 (`01_m1_inventario_patrimonial.jrxml`)

1. En Jaspersoft Studio ve a **File** → **Open File...** y abre:
   `rutas-venezuela/reports/01_m1_inventario_patrimonial.jrxml`
   *(O copia los `.jrxml` dentro de tu carpeta de proyecto en Jaspersoft Workspace).*
2. En la barra superior del editor de diseño:
   - Verifica que en el selector de Data Adapter aparezca **`RutasVenezuela_PostgreSQL`**.
3. Haz clic en la pestaña **Preview** (en la parte inferior del editor).
4. En el panel izquierdo de **Input Parameters** puedes dejar todos los filtros en blanco/null para ver el inventario nacional completo, o probar filtros específicos:
   - `P_COD_ESTADO`: `'DC'` (o `'FA'`, `'ME'`, `'NE'`, `'MI'`, `'ZU'`, `'SU'`, `'BO'`)
   - `P_COD_MUNICIPIO`: `'LIB'`
   - `P_COD_PARROQUIA`: `'CAT'`
   - `P_ID_CATEGORIA`: `1` (`Monumento Historico`)
   - `P_ESTADO_OPERATIVO`: `'Disponible'` o `'En restauracion'`
5. Presiona el botón verde **Play (Run the report)**.
6. Para exportar el reporte para la entrega o revisión: haz clic en el ícono de **Save / Export** sobre la vista previa y elige **PDF**, **XLSX** o **HTML**.

---

## 5. Notas Técnicas del Diseño SQL en Jaspersoft (Para Todo el Equipo)

- El `.jrxml` consulta directamente la vista **`VW_M1_INVENTARIO_PATRIMONIAL`** y usa `EXISTS` sobre **`VW_M1_INVENTARIO_PATRIMONIAL_CAT`** para filtrar por categoría, cumpliendo la prohibición de la Prof. Marlene (cero `SELECT (query)` ni `FROM (query)`) y respetando el principio de mínimo privilegio de `usr_reportes`.
- **Para Andrea (M2) y Leonardo (M3):** Pueden usar este mismo Data Adapter `RutasVenezuela_PostgreSQL` (`usr_reportes` / `admin_rutas`) y duplicar la estructura base de `01_m1_inventario_patrimonial.jrxml` para crear:
  - `reports/02_m2_conectividad_aforo_transbordos.jrxml` (sobre su vista de transbordos M2)
  - `reports/03_m3_observatorio_incidencias.jrxml` (sobre su vista de incidencias M3)

---

## 6. Solución de Problemas Frecuentes (Troubleshooting)

### A. `org.postgresql.util.PSQLException: Connection to localhost:5432 refused`
El driver JDBC de PostgreSQL sí está cargado correctamente, pero **ningún servidor está aceptando conexiones en el puerto `5432`** (normalmente porque el contenedor Docker está apagado). Pasos para resolverlo:

1. **Abre Docker Desktop** y verifica que el indicador inferior izquierdo diga **Engine running**.
2. Desde una terminal dentro de `rutas-venezuela/`, enciende el contenedor de PostgreSQL y verifica su estado:
   ```powershell
   docker compose up -d
   docker compose ps
   ```
   Debes ver el contenedor `rutas_venezuela_postgres` en estado **`Up`**.
3. **Usa `127.0.0.1` en lugar de `localhost`:** Si `docker compose ps` ya muestra `Up` pero Jaspersoft sigue arrojando *Connection refused* en Windows, cambia la **JDBC Url** a:
   ```text
   jdbc:postgresql://127.0.0.1:5432/rutas_venezuela_db
   ```
   *(Java suele resolver `localhost` a IPv6 `::1`, mientras Docker Desktop/WSL2 puede exponer el puerto solo por IPv4 `127.0.0.1`).*
4. **Conflicto de puerto:** Confirma que `.env` tiene `POSTGRES_PORT=5432` y que no tienes un servicio local de PostgreSQL nativo ocupando ese puerto.

### B. `FATAL: role "usr_reportes" does not exist` o `database "rutas_venezuela_db" does not exist`
El contenedor arrancó antes de tener los scripts de `database/` o con un volumen viejo vacío. Reconstruye la base limpia desde cero:
```powershell
docker compose down -v && docker compose up -d
```
*(Si solo tienes los scripts del Módulo 1 en tu rama local, también puedes ejecutar `python .\tools\verify_db_m1.py` para cargarlos y validarlos).*

### C. `ClassNotFoundException: org.postgresql.Driver`
Descarga `postgresql-42.7.x.jar` desde `https://jdbc.postgresql.org/download/`, abre el Data Adapter en Jaspersoft Studio, entra a la pestaña **Driver Classpath** → **Add** y selecciona el archivo `.jar`.
