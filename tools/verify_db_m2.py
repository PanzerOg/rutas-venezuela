"""
============================================================================
Archivo: tools/verify_db_m2.py
Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
Descripción: Suite de verificación integral de base de datos del Módulo 2:
             auditoría estática SQL (cero SELECT * y cero subconsultas en
             SELECT/FROM), conteos de tablas/vistas/seeds, cálculo dinámico
             de los 4 atributos derivados, seguridad lógica DCL por rol,
             triggers de integridad (RR-M2-01..09, XOR, especialización,
             historial), consultas complejas y RF-VA-02 en transacción con
             ROLLBACK.
============================================================================
"""
from __future__ import annotations

import os
import re
import xml.etree.ElementTree as ET
from pathlib import Path

import psycopg2
import psycopg2.extras
from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[1]
ENV_PATH = REPO_ROOT / ".env"
if ENV_PATH.exists():
    load_dotenv(ENV_PATH)

DB_CFG = {
    "host": os.getenv("POSTGRES_HOST", "localhost"),
    "port": int(os.getenv("POSTGRES_PORT", "5432")),
    "dbname": os.getenv("POSTGRES_DB", "rutas_venezuela_db"),
    "user": os.getenv("POSTGRES_USER", "admin_rutas"),
    "password": os.getenv("POSTGRES_PASSWORD", "rutas_dev_password_2026"),
}

M2_SQL_FILES = [
    REPO_ROOT / "database/01_ddl/04_m2_infraestructura_rutas.sql",
    REPO_ROOT / "database/01_ddl/07_m2_vistas_indices.sql",
    REPO_ROOT / "database/02_security/03_m2_privilegios.sql",
    REPO_ROOT / "database/03_logic/02_m2_plpgsql.sql",
    REPO_ROOT / "database/04_seeds/03_m2_seeds.sql",
]


def strip_sql_comments(sql: str) -> str:
    no_block = re.sub(r"/\*.*?\*/", "", sql, flags=re.DOTALL)
    return "\n".join(line.split("--", 1)[0] for line in no_block.splitlines())


def check_static_sql_rules() -> None:
    print("\n--- 1. Auditoría Estática de Reglas SQL (Cátedra Prof. Marlene) ---")
    for path in M2_SQL_FILES:
        assert path.exists(), f"Archivo faltante: {path}"
        raw = path.read_text(encoding="utf-8")
        assert "\r\n" not in raw, f"El archivo {path.name} contiene CRLF (debe ser LF)."
        assert "Andrea Valentina Gamarra Rengifo - C.I. 28.492.138" in raw, (
            f"Falta encabezado de autoría en {path.name}"
        )
        cleaned = strip_sql_comments(raw)
        assert not re.search(r"\bSELECT\s+(\w+\.)?\*", cleaned, flags=re.IGNORECASE), (
            f"SELECT * prohibido detectado en {path.name}"
        )
        assert not re.search(r"\bFROM\s*\(\s*SELECT\b", cleaned, flags=re.IGNORECASE), (
            f"Tabla derivada FROM (SELECT ...) prohibida en {path.name}"
        )
        assert not re.search(
            r"\bSELECT\b(?:(?!\bFROM\b)[^;])*\(\s*SELECT\b",
            cleaned,
            flags=re.IGNORECASE | re.DOTALL,
        ), (
            f"Subconsulta en cláusula SELECT prohibida en {path.name}"
        )
        print(f"  [PASS] {path.relative_to(REPO_ROOT)} -> LF, autoría, cero SELECT *, cero subconsultas SELECT/FROM")


def check_counts_and_derived() -> None:
    print("\n--- 2. Conteo de Seeds y Verificación de los 4 Atributos Derivados ---")
    m2_tables = [
        "tramo_via", "condicion_terreno", "tramo_condicion", "modo_transporte",
        "tramo_modo", "parada_transporte", "adyacente_a", "cerca_de",
        "ruta", "ruta_fija", "ruta_dinamica", "prefiere_modo",
        "ruta_categoria", "sirve_a", "itinerario_paso", "recorre_tramo",
        "historial_recorrido", "historial_paso",
    ]
    m2_views = [
        "vw_m2_tramos_via_detalle",
        "vw_m2_paradas_detalle",
        "vw_m2_conectividad_aforo_transbordos",
        "vw_m2_rutas_catalogo",
        "vw_m2_itinerario_pasos_detalle",
        "vw_m2_historial_recorrido_detalle",
        "vw_m2_consulta_movilidad_accesible",
    ]
    with psycopg2.connect(**DB_CFG) as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            for tbl in m2_tables:
                cur.execute(f"SELECT COUNT(*) AS cnt FROM {tbl};")
                cnt = int(cur.fetchone()["cnt"])
                assert cnt > 0, f"Tabla M2 vacía tras seeds: {tbl}"
                print(f"  tabla {tbl:24s} -> {cnt} filas")

            for vw in m2_views:
                cur.execute(f"SELECT COUNT(*) AS cnt FROM {vw};")
                cnt = int(cur.fetchone()["cnt"])
                assert cnt > 0, f"Vista M2 vacía tras seeds: {vw}"
                print(f"  vista {vw:36s} -> {cnt} filas")

            # Verificar exclusión física de derivados en tablas base
            cur.execute(
                """
                SELECT table_name, column_name
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name IN ('tramo_via','itinerario_paso','historial_recorrido','parada_transporte')
                  AND column_name IN ('desnivel_m','pendiente_pct','tiempo_acumulado_min','duracion_real','modalidad');
                """
            )
            forbidden = cur.fetchall()
            assert len(forbidden) == 0, f"Columnas prohibidas encontradas: {forbidden}"

            # Verificar cálculo dinámico de los 4 derivados en vistas
            cur.execute(
                "SELECT cod_via, desnivel_m, pendiente_pct FROM VW_M2_TRAMOS_VIA_DETALLE WHERE cod_via = 'VIA-CCS-UNI';"
            )
            tr = cur.fetchone()
            assert float(tr["desnivel_m"]) == 4.50 and float(tr["pendiente_pct"]) == 1.41
            print(f"  [PASS] Derivados 1 & 2 (Tramo VIA-CCS-UNI): desnivel_m={tr['desnivel_m']}m, pendiente_pct={tr['pendiente_pct']}%")

            cur.execute(
                """
                SELECT nro_paso, tiempo_acumulado_min
                FROM VW_M2_ITINERARIO_PASOS_DETALLE
                WHERE cod_estado = 'DC' AND cod_municipio = 'LIB' AND nombre_ruta = 'Circuito Casco Historico Inclusivo'
                ORDER BY nro_paso;
                """
            )
            pasos = [int(r["tiempo_acumulado_min"]) for r in cur.fetchall()]
            assert pasos == [0, 10, 25, 45], f"tiempo_acumulado_min inesperado: {pasos}"
            print(f"  [PASS] Derivado 3 (tiempo_acumulado_min): {pasos} min")

            cur.execute(
                """
                SELECT nombre_ruta, completado, duracion_real
                FROM VW_M2_HISTORIAL_RECORRIDO_DETALLE
                ORDER BY id_recorrido;
                """
            )
            hists = cur.fetchall()
            assert float(hists[0]["duracion_real"]) == 75.00
            assert float(hists[1]["duracion_real"]) == 80.00
            assert hists[2]["duracion_real"] is None and hists[2]["completado"] is False
            print("  [PASS] Derivado 4 (duracion_real): 75.00 min, 80.00 min y NULL (en curso)")

            # Verificar homonimia "Ruta del Cacao" en 3 municipios distintos
            cur.execute("SELECT COUNT(*) AS cnt FROM Ruta WHERE nombre_ruta = 'Ruta del Cacao';")
            cacao_cnt = int(cur.fetchone()["cnt"])
            assert cacao_cnt == 3, f"Se esperaban 3 rutas homónimas 'Ruta del Cacao', hay {cacao_cnt}"
            print(f"  [PASS] Homonimia territorial de rutas: {cacao_cnt} rutas 'Ruta del Cacao' en distintos municipios")


def check_dcl_security() -> None:
    print("\n--- 3. Pruebas de Seguridad Lógica (DCL por Rol) ---")

    def conn_as(user: str, password: str):
        return psycopg2.connect(
            host=DB_CFG["host"], port=DB_CFG["port"], dbname=DB_CFG["dbname"],
            user=user, password=password,
        )

    # usr_reportes: puede leer vista estratégica, NO tablas base
    with conn_as("usr_reportes", "rutas_reportes_2026") as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS;")
            cnt = cur.fetchone()[0]
            assert cnt >= 9
            print(f"  [PASS] usr_reportes lee VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS ({cnt} paradas)")

            for forbidden_tbl in ("Tramo_Via", "Parada_Transporte", "Historial_Recorrido"):
                cur.execute("SAVEPOINT sp_dcl;")
                try:
                    cur.execute(f"SELECT COUNT(*) FROM {forbidden_tbl};")
                    raise AssertionError(f"usr_reportes pudo leer tabla restringida {forbidden_tbl}!")
                except psycopg2.errors.InsufficientPrivilege:
                    cur.execute("ROLLBACK TO SAVEPOINT sp_dcl;")
                    print(f"  [PASS rechazo DCL] usr_reportes bloqueado en {forbidden_tbl}")

    # usr_visitante_m1: lee M2, bloqueado en escritura de infraestructura
    with conn_as("usr_visitante_m1", "rutas_visitante_2026") as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM VW_M2_RUTAS_CATALOGO;")
            assert cur.fetchone()[0] >= 7
            cur.execute("SAVEPOINT sp_vis;")
            try:
                cur.execute("DELETE FROM Tramo_Via WHERE cod_via = 'VIA-CCS-UNI';")
                raise AssertionError("rol_visitante pudo borrar Tramo_Via!")
            except psycopg2.errors.InsufficientPrivilege:
                cur.execute("ROLLBACK TO SAVEPOINT sp_vis;")
                print("  [PASS rechazo DCL] rol_visitante bloqueado para modificar Tramo_Via")

    # usr_ente_m1: bloqueado en modificación de historiales personales
    with conn_as("usr_ente_m1", "rutas_ente_2026") as conn:
        with conn.cursor() as cur:
            cur.execute("SAVEPOINT sp_ent;")
            try:
                cur.execute("DELETE FROM Historial_Recorrido;")
                raise AssertionError("rol_ente_publico pudo borrar Historial_Recorrido!")
            except psycopg2.errors.InsufficientPrivilege:
                cur.execute("ROLLBACK TO SAVEPOINT sp_ent;")
                print("  [PASS rechazo DCL] rol_ente_publico bloqueado para borrar Historial_Recorrido")


def expect_fail(cur, label: str, sql: str, params=None) -> None:
    cur.execute("SAVEPOINT sp_test;")
    try:
        cur.execute(sql, params)
        cur.execute("SET CONSTRAINTS ALL IMMEDIATE;")
    except psycopg2.Error as exc:
        cur.execute("ROLLBACK TO SAVEPOINT sp_test;")
        first_line = exc.pgerror.splitlines()[0] if exc.pgerror else str(exc)
        print(f"  [PASS rechazo esperado] {label}: {first_line}")
        return
    raise AssertionError(f"FALLO: Se esperaba error en '{label}' pero tuvo éxito!")


def check_plpgsql_and_queries() -> None:
    print("\n--- 4. Pruebas Integrales de Triggers, Consultas Complejas y RF-VA-02 (ROLLBACK) ---")
    conn = psycopg2.connect(**DB_CFG)
    conn.autocommit = False
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # 1. Consulta de Transbordo (5 km)
            cur.execute(
                "SELECT cod_terminal, modalidad, distancia_3d_m FROM FN_PARADAS_TRANSBORDO_5KM('DC','LIB','CAT','Casa Natal del Libertador',5000);"
            )
            p5k = cur.fetchall()
            codes_5k = {r["cod_terminal"] for r in p5k}
            assert "MET-CCS-CAP" in codes_5k and "BUS-CCS-PAN" in codes_5k
            assert "BUS-CCS-BAR" not in codes_5k, "Parada con vía cerrada/sin luz no debe aparecer"
            print(f"  [PASS] FN_PARADAS_TRANSBORDO_5KM (Casa Natal) -> {len(p5k)} paradas activas e iluminadas: {sorted(codes_5k)}")

            # 2. Consulta de Movilidad (Accesibilidad Universal)
            cur.execute("SELECT nombre_ruta FROM FN_RUTA_ACCESIBLE_UNIVERSAL(NULL, NULL, 8.00, 4::SMALLINT);")
            rutas_acc = {r["nombre_ruta"] for r in cur.fetchall()}
            assert "Circuito Casco Historico Inclusivo" in rutas_acc
            assert "Corredor Patrimonial Trolebus Merida" in rutas_acc
            assert "Travesia Mirador El Calvario" not in rutas_acc
            print(f"  [PASS] FN_RUTA_ACCESIBLE_UNIVERSAL -> {sorted(rutas_acc)} (excluye El Calvario 15.71%)")

            # 3. Funciones de derivados
            cur.execute("SELECT desnivel_m, pendiente_pct, clasificacion_pendiente FROM FN_DESNIVEL_TRAMO('VIA-CCS-ESC');")
            esc = cur.fetchone()
            assert esc["clasificacion_pendiente"] == "Pronunciada"
            cur.execute("SELECT FN_TIEMPO_ACUMULADO_PASO('DC','LIB','Circuito Casco Historico Inclusivo',4) AS acum;")
            assert int(cur.fetchone()["acum"]) == 45
            print("  [PASS] FN_DESNIVEL_TRAMO y FN_TIEMPO_ACUMULADO_PASO verificadas")

            # 4. Triggers de integridad
            expect_fail(
                cur, "RR-M2-01 activar parada con vía en Cierre total",
                "UPDATE Parada_Transporte SET estado_disponibilidad = 'Activa' WHERE cod_terminal = 'BUS-CCS-BAR';"
            )
            expect_fail(
                cur, "RR-M2-02 salto en Itinerario_Paso",
                "INSERT INTO Itinerario_Paso VALUES ('DC','LIB','Circuito Casco Historico Inclusivo',6,10,1);"
            )
            expect_fail(
                cur, "RR-M2-02 borrar paso intermedio dejando hueco",
                "DELETE FROM Itinerario_Paso WHERE cod_estado='DC' AND cod_municipio='LIB' AND nombre_ruta='Circuito Casco Historico Inclusivo' AND nro_paso=2;"
            )
            expect_fail(
                cur, "RR-M2-04 XOR Punto_Itinerario (Parada reutilizando id Hito=1)",
                "INSERT INTO Parada_Transporte VALUES ('PAR-X','X','MET',10,4,'06:00','20:00','Activa',5,100,10.5,-66.9,900,TRUE,TRUE,FALSE,FALSE,FALSE,FALSE,1);"
            )
            expect_fail(
                cur, "RR-M3-07 XOR Elemento_Afectable (Tramo reutilizando id Hito=1)",
                "INSERT INTO Tramo_Via VALUES ('VIA-X','X','Calle',100,'Operativa',TRUE,10.5,-66.9,900,10.51,-66.91,901,1);"
            )
            expect_fail(
                cur, "RR-M3-13 XOR Objeto_Evaluable (Ruta reutilizando id Hito=1)",
                "INSERT INTO Ruta VALUES ('DC','LIB','Ruta X',30,'09:00','Baja','Urbana','Fija',1);"
            )
            expect_fail(
                cur, "RR-M2-09 Sirve_A con parada En mantenimiento",
                "INSERT INTO Sirve_A VALUES ('DC','LIB','Circuito Casco Historico Inclusivo','BUS-CCS-BAR');"
            )
            expect_fail(
                cur, "TG_EXCLUSIVIDAD_RUTA insertar Fija en Ruta_Dinamica",
                "INSERT INTO Ruta_Dinamica VALUES ('DC','LIB','Circuito Casco Historico Inclusivo',1);"
            )
            expect_fail(
                cur, "TG_VALIDAR_HISTORIAL_PASO punto incorrecto en recorrido",
                "INSERT INTO Historial_Paso VALUES (3,3,'2026-12-01 14:40:00',1);"
            )

            # 5. Propagación automática de cierre total (TG_SINCRONIZAR_CIERRE_VIA)
            cur.execute("UPDATE Tramo_Via SET estado_via = 'Cierre total' WHERE cod_via = 'VIA-CCS-UNI';")
            cur.execute("SELECT estado_disponibilidad FROM Parada_Transporte WHERE cod_terminal = 'MET-CCS-CAP';")
            assert cur.fetchone()["estado_disponibilidad"] == "En mantenimiento"
            print("  [PASS] TG_SINCRONIZAR_CIERRE_VIA: cierre en VIA-CCS-UNI pasó MET-CCS-CAP a 'En mantenimiento'")

            # Revertir cierre con savepoint mental — ahora probar RF-VA-02 en Mérida (tramo operativo)
            cur.execute("SELECT id_usuario FROM Visitante ORDER BY id_usuario LIMIT 1;")
            id_vis = cur.fetchone()["id_usuario"]
            cur.execute(
                "CALL SP_GENERAR_RUTA_ACCESIBLE('ME','LIB','Ruta Inclusiva Generada Test',%s,120,4::SMALLINT,8.00,'09:00',ARRAY['BRT'],3,NULL,NULL);",
                (id_vis,),
            )
            gen = cur.fetchone()
            assert int(gen["p_total_pasos"]) >= 2 and int(gen["p_duracion_calculada_min"]) > 0
            print(f"  [PASS] SP_GENERAR_RUTA_ACCESIBLE (RF-VA-02 Mérida) -> pasos={gen['p_total_pasos']}, duracion={gen['p_duracion_calculada_min']} min")

        conn.rollback()
        print("  [OK] ROLLBACK completado sin alterar seeds.")
    finally:
        conn.close()


def check_jrxml_report() -> None:
    print("\n--- 5. Validación de Plantilla Jaspersoft (.jrxml) con usuario usr_reportes ---")
    jrxml_path = REPO_ROOT / "reports/02_m2_conectividad_aforo_transbordos.jrxml"
    assert jrxml_path.exists(), f"Falta plantilla JRXML: {jrxml_path}"
    raw = jrxml_path.read_text(encoding="utf-8")
    assert "\r\n" not in raw, "El archivo .jrxml contiene CRLF (debe ser LF)."
    assert "Andrea Valentina Gamarra Rengifo - C.I. 28.492.138" in raw, "Falta autoría en el .jrxml"

    root = ET.fromstring(raw)
    ns = {"jr": "http://jasperreports.sourceforge.net/jasperreports"}
    q_el = root.find("jr:queryString", ns)
    assert q_el is not None and q_el.text, "Falta <queryString> en el .jrxml"
    jr_sql = q_el.text.strip()

    # Verificar reglas de cátedra sobre el SQL embebido del .jrxml
    assert not re.search(r"\bSELECT\s+(\w+\.)?\*", jr_sql, flags=re.IGNORECASE), "SELECT * prohibido en JRXML"
    assert not re.search(r"\bFROM\s*\(\s*SELECT\b", jr_sql, flags=re.IGNORECASE), "FROM (SELECT ...) prohibido en JRXML"
    assert not re.search(
        r"\bSELECT\b(?:(?!\bFROM\b)[^;])*\(\s*SELECT\b",
        jr_sql,
        flags=re.IGNORECASE | re.DOTALL,
    ), "Subconsulta en SELECT prohibida en JRXML"

    # Verificar parámetros esperados
    param_names = {p.attrib.get("name") for p in root.findall("jr:parameter", ns)}
    for expected_p in ("P_COD_MODO", "P_NIVEL_ACCESIBILIDAD", "P_ESTADO_DISPONIBILIDAD"):
        assert expected_p in param_names, f"Falta parámetro {expected_p} en .jrxml"

    # Traducir placeholders $P{...} a %(...)s para ejecutar la consulta real con usr_reportes
    pg_sql = re.sub(r"\$P\{(\w+)\}", r"%(\1)s", jr_sql)

    with psycopg2.connect(
        host=DB_CFG["host"],
        port=DB_CFG["port"],
        dbname=DB_CFG["dbname"],
        user="usr_reportes",
        password="rutas_reportes_2026",
    ) as conn:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            # 1) Sin filtros
            cur.execute(pg_sql, {"P_COD_MODO": None, "P_NIVEL_ACCESIBILIDAD": None, "P_ESTADO_DISPONIBILIDAD": None})
            rows_all = cur.fetchall()
            assert len(rows_all) == 9, f"Sin filtros esperaba 9 paradas, obtuvo {len(rows_all)}"
            print(f"  [PASS] JRXML sin filtros (usr_reportes) -> {len(rows_all)} paradas")

            # 2) Filtro P_COD_MODO = 'MET'
            cur.execute(pg_sql, {"P_COD_MODO": "MET", "P_NIVEL_ACCESIBILIDAD": None, "P_ESTADO_DISPONIBILIDAD": None})
            rows_met = cur.fetchall()
            assert len(rows_met) == 3 and all(r["cod_modo"] == "MET" for r in rows_met)
            print(f"  [PASS] JRXML P_COD_MODO='MET' -> {len(rows_met)} paradas de Metro")

            # 3) Filtro P_NIVEL_ACCESIBILIDAD = 4
            cur.execute(pg_sql, {"P_COD_MODO": None, "P_NIVEL_ACCESIBILIDAD": 4, "P_ESTADO_DISPONIBILIDAD": None})
            rows_acc = cur.fetchall()
            assert len(rows_acc) == 8 and all(int(r["nivel_accesibilidad"]) >= 4 for r in rows_acc)
            print(f"  [PASS] JRXML P_NIVEL_ACCESIBILIDAD=4 -> {len(rows_acc)} paradas accesibles")

            # 4) Filtro P_ESTADO_DISPONIBILIDAD = 'En mantenimiento'
            cur.execute(pg_sql, {"P_COD_MODO": None, "P_NIVEL_ACCESIBILIDAD": None, "P_ESTADO_DISPONIBILIDAD": "En mantenimiento"})
            rows_mnt = cur.fetchall()
            assert len(rows_mnt) == 1 and rows_mnt[0]["cod_terminal"] == "BUS-CCS-BAR"
            print(f"  [PASS] JRXML P_ESTADO_DISPONIBILIDAD='En mantenimiento' -> 1 parada ({rows_mnt[0]['cod_terminal']}, vía: {rows_mnt[0]['estado_via_adyacente']})")


def main() -> None:
    print("============================================================================")
    print("VERIFICACIÓN INTEGRAL DE BASE DE DATOS — MÓDULO 2 (Andrea Gamarra)")
    print("============================================================================")
    check_static_sql_rules()
    check_counts_and_derived()
    check_dcl_security()
    check_plpgsql_and_queries()
    check_jrxml_report()
    print("\n[SUCCESS] TODAS LAS VERIFICACIONES DE BASE DE DATOS Y JASPERSOFT M2 PASARON AL 100%.")


if __name__ == "__main__":
    main()
