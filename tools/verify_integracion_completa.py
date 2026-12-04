"""
============================================================================
Archivo: tools/verify_integracion_completa.py
Módulo: Base común (Integración M1 + M2 + M3 y Autenticación por Roles)
Autor responsable: José Alejandro Montes de Oca Tineo - C.I. 31.066.053
Descripción: Verifica que todas las 52 tablas base tengan datos, confirma las
             30 vistas en PostgreSQL y prueba por HTTP real (uvicorn) el
             acceso RBAC con SET LOCAL ROLE para los 5 perfiles del sistema.
============================================================================
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

import httpx
import psycopg2

REPO = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db import get_db_config  # noqa: E402

BASE_URL = os.getenv("VERIFY_BASE_URL", "http://127.0.0.1:8011")

EXPECTED_52_TABLES = [
    "punto_itinerario", "elemento_afectable", "objeto_evaluable",
    "elemento_servicio", "validador_acceso", "reportante",
    "estado", "municipio", "parroquia", "hito_turistico", "categoria",
    "hito_categoria", "horario_hito", "evento_actividad", "sede_de_evento",
    "recurso_3d", "punto_anclaje_ra",
    "tramo_via", "condicion_terreno", "tramo_condicion", "modo_transporte",
    "tramo_modo", "parada_transporte", "adyacente_a", "cerca_de", "ruta",
    "ruta_fija", "ruta_dinamica", "prefiere_modo", "ruta_categoria",
    "sirve_a", "itinerario_paso", "recorre_tramo", "historial_recorrido",
    "historial_paso",
    "actor_usuario", "visitante", "accesibilidad_visitante", "guia_turistico",
    "especialidad_guia", "idioma_guia", "comercio_aliado",
    "horario_atencion_comercio", "ente_publico", "tutela", "adscrito_a",
    "experiencia_promocional", "detalle_experiencia", "credencial_acceso",
    "evaluacion_experiencia", "reporte_incidencia", "prorroga_incidencia",
]


def verify_database_completeness() -> None:
    print("=== 1. Verificacion integral de PostgreSQL (52 tablas + 30 vistas) ===", flush=True)
    with psycopg2.connect(**get_db_config()) as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT table_name, table_type
                FROM information_schema.tables
                WHERE table_schema = 'public';
                """
            )
            found = {row[0]: row[1] for row in cur.fetchall()}
            base_tables = [name for name, kind in found.items() if kind == "BASE TABLE"]
            views = [name for name, kind in found.items() if kind == "VIEW"]
            assert len(base_tables) == 52, f"Esperaba 52 tablas base, obtuvo {len(base_tables)}"
            assert len(views) == 30, f"Esperaba 30 vistas, obtuvo {len(views)}"

            empty_tables: list[str] = []
            for table in EXPECTED_52_TABLES:
                assert table in found, f"Tabla esperada faltante: {table}"
                cur.execute(f"SELECT COUNT(*) FROM {table};")
                cnt = int(cur.fetchone()[0])
                if cnt <= 0:
                    empty_tables.append(table)
                print(f"  {table:28s} -> {cnt} filas")
            assert not empty_tables, f"Tablas sin datos de prueba: {empty_tables}"
    print("[PASS] 52 tablas con datos (>0 filas) y 30 vistas confirmadas.", flush=True)


def login_as(client: httpx.Client, tipo_actor: str, identificador: str, complemento: str | None = None) -> dict[str, str]:
    resp = client.post(
        "/api/auth/login",
        json={
            "tipo_actor": tipo_actor,
            "identificador": identificador,
            "complemento": complemento,
            "contrasena": "RutasDemo2026!",
        },
    )
    assert resp.status_code == 200, f"Login fallo para {tipo_actor}/{identificador}: {resp.status_code} {resp.text}"
    token = resp.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200, f"/api/auth/me fallo: {me.status_code} {me.text}"
    return headers


def verify_http_rbac() -> None:
    print("\n=== 2. Verificacion HTTP en vivo (Frontend + M1 + M2 + M3 + 5 Roles) ===", flush=True)
    with httpx.Client(base_url=BASE_URL, timeout=15.0, trust_env=False) as client:
        for _ in range(10):
            try:
                r_home = client.get("/")
                break
            except httpx.ConnectError:
                import time
                time.sleep(0.5)
        else:
            r_home = client.get("/")
        assert r_home.status_code == 200 and "auth-screen" in r_home.text and "m2-vias" in r_home.text and "m2-ruteo-inclusivo" in r_home.text, (
            f"GET / fallo o faltan rutas M2: status={r_home.status_code}"
        )
        assert client.get("/js/modules/m2_infraestructura.js").status_code == 200
        r_m3 = client.get("/modulo-3/")
        assert r_m3.status_code == 200

        r_health = client.get("/api/health")
        assert r_health.status_code == 200
        health = r_health.json()
        assert health["modulos_activos"] == {
            "m1_patrimonio": True,
            "m2_infraestructura": True,
            "m3_transacciones": True,
        }, f"Modulos inesperados: {health}"
        assert health["hitos_registrados"] >= 18
        assert health["rutas_registradas"] >= 7
        assert health["actores_registrados"] >= 40
        print("[PASS] /, /modulo-3/ y /api/health:", health, flush=True)

        # Sin token -> 401
        for path in ("/api/m1/hitos", "/api/m2/rutas", "/api/m3/experiencias"):
            assert client.get(path).status_code == 401, f"Se esperaba 401 sin token en {path}"
        print("[PASS] Rechazo 401 sin token confirmado en M1, M2 y M3.", flush=True)

        # Login de los 5 perfiles
        h_admin = login_as(client, "Ente", "G-99000004-0")
        h_ente = login_as(client, "Ente", "G-99000001-0")
        h_vis = login_as(client, "Visitante", "V-90000001", "Cedula")
        h_guia = login_as(client, "Guia", "RTN-DEMO-1", "LIC-DEMO-1")
        h_com = login_as(client, "Comercio", "J-99000001-0")
        print("[PASS] Login PBKDF2 + Bearer + /api/auth/me exitoso para los 5 roles.", flush=True)

        # Pruebas Admin (global) + Integracion M1 -> M2 en Ficha Integral
        det = client.get(
            "/api/m1/hitos/detalle",
            params={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "cod_parroquia": "CAT",
                "nombre_hito": "Casa Natal del Libertador",
            },
            headers=h_admin,
        )
        assert det.status_code == 200, f"Ficha Integral fallo: {det.status_code} {det.text}"
        assert len(det.json()["rutas_m2"]) >= 1, "Debe incluir ruta(s) de M2 asociadas al hito"

        for csv_path in (
            "/api/m1/reportes/inventario-patrimonial/csv",
            "/api/m2/reportes/conectividad-aforo/csv",
            "/api/m3/observatorio.csv",
        ):
            r_csv = client.get(csv_path, headers=h_admin)
            assert r_csv.status_code == 200, f"CSV {csv_path} fallo: {r_csv.status_code}"
            assert "text/csv" in r_csv.headers.get("content-type", "")
        assert client.get("/api/m3/actores", headers=h_admin).status_code == 200
        print("[PASS] Admin: Ficha Integral M1->M2, /api/m3/actores y 3 CSVs estrategicos.", flush=True)

        # Catalogo auxiliar M2 disponible para los 5 perfiles sin error DCL sobre Visitante
        for label, hdrs in (("Admin", h_admin), ("Ente", h_ente), ("Visitante", h_vis), ("Guia", h_guia), ("Comercio", h_com)):
            aux_r = client.get("/api/m2/catalogos/auxiliares", headers=hdrs)
            assert aux_r.status_code == 200, f"{label} fallo /api/m2/catalogos/auxiliares: {aux_r.status_code} {aux_r.text}"
        print("[PASS] /api/m2/catalogos/auxiliares responde 200 en los 5 roles.", flush=True)

        # Pruebas Visitante
        for ok_path in (
            "/api/m1/hitos",
            "/api/m1/visor-ra?latitud=10.5062&longitud=-66.91461&elevacion=2.0",
            "/api/m2/rutas",
            "/api/m2/historiales",
            "/api/m2/consultas/movilidad-accesible",
            "/api/m3/experiencias",
            "/api/m3/credenciales",
        ):
            assert client.get(ok_path, headers=h_vis).status_code == 200, f"Visitante fallo GET {ok_path}"
        for method, deny_path, body in (
            ("POST", "/api/m1/estados", {"cod_estado": "XX", "nombre_estado": "No"}),
            ("POST", "/api/m2/tramos", {"cod_via": "X"}),
            ("GET", "/api/m1/reportes/inventario-patrimonial", None),
            ("GET", "/api/m2/reportes/conectividad-aforo", None),
            ("GET", "/api/m3/actores", None),
            ("GET", "/api/m3/observatorio", None),
        ):
            r = client.request(method, deny_path, json=body, headers=h_vis)
            assert r.status_code == 403, f"Visitante debio recibir 403 en {method} {deny_path}, obtuvo {r.status_code}"

        # Visitante ejecuta RF-VA-02 y luego elimina su propia ruta dinamica; bloqueado al borrar Ruta_Fija
        gen_r = client.post(
            "/api/m2/ruteo-inclusivo/generar",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": "Ruta RBAC Prueba Visitante",
                "id_usuario": 999999,
                "ventana_min": 120,
                "nivel_min_accesibilidad": 4,
                "pendiente_max_pct": 8.0,
                "hora_inicio": "09:00:00",
                "max_hitos": 3,
            },
            headers=h_vis,
        )
        assert gen_r.status_code == 201, f"Visitante fallo RF-VA-02: {gen_r.status_code} {gen_r.text}"
        del_r = client.delete(
            "/api/m2/rutas",
            params={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": "Ruta RBAC Prueba Visitante"},
            headers=h_vis,
        )
        assert del_r.status_code == 200, f"Visitante fallo al borrar su ruta dinamica: {del_r.status_code} {del_r.text}"
        deny_fija = client.delete(
            "/api/m2/rutas",
            params={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": "Circuito Casco Historico Inclusivo"},
            headers=h_vis,
        )
        assert deny_fija.status_code == 403, f"Visitante debio recibir 403 al borrar Ruta_Fija, obtuvo {deny_fija.status_code}"
        print("[PASS] Visitante: consultas M1/M2/M3, RF-VA-02 propio y restricciones RBAC 403 verificadas.", flush=True)

        # Pruebas Ente Publico
        for ok_path in (
            "/api/m1/reportes/inventario-patrimonial",
            "/api/m2/reportes/conectividad-aforo",
            "/api/m3/incidencias/bandeja",
            "/api/m3/observatorio",
        ):
            assert client.get(ok_path, headers=h_ente).status_code == 200, f"Ente fallo GET {ok_path}"
        assert client.post("/api/m1/estados", json={"cod_estado": "XX", "nombre_estado": "No"}, headers=h_ente).status_code == 403
        assert client.post("/api/m2/ruteo-inclusivo/generar", json={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": "X", "id_usuario": 1, "ventana_min": 60}, headers=h_ente).status_code == 403
        assert client.get("/api/m3/actores", headers=h_ente).status_code == 403
        print("[PASS] Ente Publico: reportes/bandeja OK y restricciones sobre Territorio/Ruteo/Actores 403.", flush=True)

        # Pruebas Guia y Comercio
        for label, hdrs in (("Guia", h_guia), ("Comercio", h_com)):
            for ok_path in ("/api/m1/hitos", "/api/m2/paradas", "/api/m3/credenciales"):
                assert client.get(ok_path, headers=hdrs).status_code == 200, f"{label} fallo GET {ok_path}"
            assert client.post("/api/m1/estados", json={"cod_estado": "XX", "nombre_estado": "No"}, headers=hdrs).status_code == 403
            assert client.post("/api/m2/tramos", json={"cod_via": "X"}, headers=hdrs).status_code == 403
            assert client.get("/api/m3/actores", headers=hdrs).status_code == 403
        print("[PASS] Guia y Comercio: consultas M1/M2 y credenciales M3 OK; bloqueos 403 confirmados.", flush=True)


if __name__ == "__main__":
    verify_database_completeness()
    verify_http_rbac()
    print("\nTODAS LAS VERIFICACIONES DE INTEGRACION M1+M2+M3 Y ROLES PASARON.", flush=True)
