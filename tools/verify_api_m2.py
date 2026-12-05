"""
============================================================================
Archivo: tools/verify_api_m2.py
Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
Descripción: Pruebas integrales E2E HTTP sobre la API FastAPI del Módulo 2
             usando TestClient/httpx (200/201/400/404/409/422), auditoría
             estática de cero SELECT * y cero subconsultas en SELECT/FROM,
             validación de /api/health (m2_infraestructura: true) y limpieza
             completa de registros temporales al finalizar.
============================================================================
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

from fastapi.testclient import TestClient

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app  # noqa: E402


def check_static_router_rules() -> None:
    print("\n--- 1. Auditoría Estática de backend/app/routers/m2_infraestructura.py ---")
    router_path = BACKEND_DIR / "app/routers/m2_infraestructura.py"
    raw = router_path.read_text(encoding="utf-8")
    assert "\r\n" not in raw, "m2_infraestructura.py contiene CRLF (debe ser LF)."
    assert "Andrea Valentina Gamarra Rengifo - C.I. 28.492.138" in raw, "Falta autoría en m2_infraestructura.py"
    body_without_header = "\n".join(raw.splitlines()[12:])
    assert not re.search(r"\bSELECT\s+(\w+\.)?\*", body_without_header, flags=re.IGNORECASE), (
        "SELECT * prohibido detectado en router"
    )
    assert not re.search(r"\bFROM\s*\(\s*SELECT\b", body_without_header, flags=re.IGNORECASE), (
        "Tabla derivada FROM (SELECT ...) prohibida"
    )
    assert not re.search(
        r"\bSELECT\b(?:(?!\bFROM\b)[^;\"])*\(\s*SELECT\b",
        body_without_header,
        flags=re.IGNORECASE | re.DOTALL,
    ), "Subconsulta en cláusula SELECT prohibida"
    print("  [PASS] LF, autoría, SQL puro, cero SELECT *, cero subconsultas en SELECT/FROM")


def run_api_tests() -> None:
    client = TestClient(app)

    print("\n--- 2. Auto-carga en main.py (/api/health y OpenAPI) ---")
    r_health = client.get("/api/health")
    assert r_health.status_code == 200, r_health.text
    health = r_health.json()
    assert health["status"] == "ok"
    assert health["modulos_activos"]["m1_patrimonio"] is True
    assert health["modulos_activos"]["m2_infraestructura"] is True, f"m2 no activo: {health}"
    m2_paths = [p for p in app.openapi()["paths"] if p.startswith("/api/m2/")]
    assert len(m2_paths) >= 20, f"Se esperaban >=20 rutas /api/m2/, hay {len(m2_paths)}"
    print(f"  [PASS] /api/health -> m2_infraestructura=True | {len(m2_paths)} endpoints /api/m2/* registrados")

    # Autenticación RBAC unificada (Admin) para habilitar pruebas E2E completas
    r_login = client.post(
        "/api/auth/login",
        json={
            "tipo_actor": "Ente",
            "identificador": os.getenv("M3_ADMIN_RIF", "G-99000004-0"),
            "complemento": None,
            "contrasena": "RutasDemo2026!",
        },
    )
    assert r_login.status_code == 200, f"Login Admin falló: {r_login.status_code} {r_login.text}"
    token = r_login.json()["access_token"]
    client.headers.update({"Authorization": f"Bearer {token}"})
    print("  [PASS] POST /api/auth/login (Admin) -> Bearer token activo")

    print("\n--- 3. Listados Paginados, Consultas Complejas y Reporte Estratégico ---")
    for path, min_total in [
        ("/api/m2/catalogos/condiciones", 6),
        ("/api/m2/catalogos/modos", 6),
        ("/api/m2/tramos?sort_by=pendiente_pct&sort_dir=desc", 12),
        ("/api/m2/paradas?sort_by=aforo_max&sort_dir=desc", 9),
        ("/api/m2/rutas?q=Cacao", 3),
        ("/api/m2/historiales", 3),
    ]:
        r = client.get(path)
        assert r.status_code == 200, f"{path} -> {r.status_code} {r.text}"
        d = r.json()
        for k in ("items", "total", "page", "page_size", "total_pages", "sort_by", "sort_dir"):
            assert k in d, f"Falta clave {k} en {path}"
        assert d["total"] >= min_total, f"{path}: esperaba >= {min_total}, obtuvo {d['total']}"
        print(f"  [PASS] GET {path} -> 200 (total={d['total']})")

    r_aux = client.get("/api/m2/catalogos/auxiliares")
    assert r_aux.status_code == 200 and len(r_aux.json()["modos"]) >= 6
    print("  [PASS] GET /api/m2/catalogos/auxiliares -> 200")

    # Consulta de Transbordo 5 km
    r_tr5 = client.get(
        "/api/m2/consultas/transbordo-5km",
        params={
            "cod_estado": "DC",
            "cod_municipio": "LIB",
            "cod_parroquia": "CAT",
            "nombre_hito": "Casa Natal del Libertador",
            "radio_max_m": 5000,
        },
    )
    assert r_tr5.status_code == 200, r_tr5.text
    d_tr5 = r_tr5.json()
    assert d_tr5["total"] >= 3
    assert all(x["cod_terminal"] != "BUS-CCS-BAR" for x in d_tr5["items"])
    print(f"  [PASS] Consulta Transbordo 5 km -> {d_tr5['total']} paradas operativas e iluminadas")

    # Consulta de Movilidad Accesible
    r_mov = client.get("/api/m2/consultas/movilidad-accesible", params={"pendiente_max_pct": 8.0, "nivel_min_accesibilidad": 4})
    assert r_mov.status_code == 200, r_mov.text
    nombres_mov = {x["nombre_ruta"] for x in r_mov.json()["items"]}
    assert "Circuito Casco Historico Inclusivo" in nombres_mov
    assert "Travesia Mirador El Calvario" not in nombres_mov
    print(f"  [PASS] Consulta Movilidad Accesible -> {sorted(nombres_mov)}")

    # Reporte Estratégico M2 (JSON + CSV)
    r_rep = client.get("/api/m2/reportes/conectividad-aforo", params={"nivel_min_accesibilidad": 4})
    assert r_rep.status_code == 200, r_rep.text
    d_rep = r_rep.json()
    assert d_rep["total"] >= 8 and d_rep["kpis"]["aforo_total_pax"] > 0
    r_csv = client.get("/api/m2/reportes/conectividad-aforo/csv", params={"cod_modo": "MET"})
    assert r_csv.status_code == 200 and "Codigo_Terminal" in r_csv.text and "MET-CCS-CAP" in r_csv.text
    print(f"  [PASS] Reporte Estratégico M2 JSON (total={d_rep['total']}, aforo={d_rep['kpis']['aforo_total_pax']}) y CSV -> 200")

    print("\n--- 4. Ciclos CRUD Completos + Reglas Negativas (400/404/422) + RF-VA-02 ---")
    # Validaciones 404 y 422
    assert client.get("/api/m2/tramos/NO-EXISTE").status_code == 404
    assert client.get("/api/m2/paradas/NO-EXISTE").status_code == 404
    assert client.get("/api/m2/historiales/999999").status_code == 404
    assert client.post("/api/m2/tramos", json={"cod_via": "BAD", "longitud_m": -10}).status_code == 422
    print("  [PASS] Errores controlados 404 y 422 verificados")

    via_tmp = "VIA-API-TMP"
    par_tmp = "PAR-API-TMP"
    ruta_tmp = "Ruta Temporal API M2"
    ruta_va2 = "Ruta Inclusiva API RF-VA-02"
    cond_tmp = "CND_TMP"
    modo_tmp = "MOD_TMP"
    id_hist_tmp = None

    try:
        # CRUD Catálogos
        assert client.post("/api/m2/catalogos/condiciones", json={"cod_condicion": cond_tmp, "descripcion": "Pavimento API Demo"}).status_code == 201
        assert client.put(f"/api/m2/catalogos/condiciones/{cond_tmp}", json={"descripcion": "Pavimento API Editado"}).status_code == 200
        assert client.post("/api/m2/catalogos/modos", json={"cod_modo": modo_tmp, "nombre_modo": "Tranvia Demo API"}).status_code == 201
        assert client.put(f"/api/m2/catalogos/modos/{modo_tmp}", json={"nombre_modo": "Tranvia Demo Editado"}).status_code == 200

        # CRUD Tramo Vial (RF-CRUD-05)
        r_tc = client.post(
            "/api/m2/tramos",
            json={
                "cod_via": via_tmp,
                "nombre_via": "Avenida Prueba API",
                "tipo_via": "Avenida",
                "longitud_m": 250.0,
                "estado_via": "Operativa",
                "accesible_mov_reducida": True,
                "lat_ini": 10.506,
                "lon_ini": -66.915,
                "elev_ini": 900.0,
                "lat_fin": 10.507,
                "lon_fin": -66.914,
                "elev_fin": 905.0,
                "condiciones": [cond_tmp, "PAV_LISO"],
                "modos": [modo_tmp, "PEA"],
            },
        )
        assert r_tc.status_code == 201, r_tc.text
        d_tc = r_tc.json()
        assert d_tc["desnivel_m"] == 5.0 and d_tc["pendiente_pct"] == 2.0
        assert client.put(
            f"/api/m2/tramos/{via_tmp}",
            json={
                "nombre_via": "Avenida Prueba API Editada",
                "tipo_via": "Bulevar",
                "longitud_m": 250.0,
                "estado_via": "Operativa",
                "accesible_mov_reducida": True,
                "lat_ini": 10.506,
                "lon_ini": -66.915,
                "elev_ini": 900.0,
                "lat_fin": 10.507,
                "lon_fin": -66.914,
                "elev_fin": 905.0,
                "condiciones": ["PAV_LISO"],
                "modos": ["PEA"],
            },
        ).status_code == 200
        print("  [PASS] RF-CRUD-05 (Tramos + Catálogos + derivados desnivel_m/pendiente_pct)")

        # CRUD Parada + Cerca_De + Sirve_A (RF-CRUD-06)
        r_pc = client.post(
            "/api/m2/paradas",
            json={
                "cod_terminal": par_tmp,
                "nombre_parada": "Parada Prueba API",
                "cod_modo": "MET",
                "tarifa_basica": 10.0,
                "nivel_accesibilidad": 5,
                "hora_apertura": "06:00:00",
                "hora_cierre": "22:00:00",
                "estado_disponibilidad": "Activa",
                "frecuencia_min": 5,
                "aforo_max": 300,
                "latitud": 10.5061,
                "longitud": -66.9151,
                "elevacion": 900.0,
                "techo": True,
                "iluminacion_nocturna": True,
                "taquilla": True,
                "vigilancia": True,
                "estac_transferencia": True,
                "resguardo_bicicletas": False,
                "cod_vias": [via_tmp],
            },
        )
        assert r_pc.status_code == 201, r_pc.text
        id_pit_tmp = r_pc.json()["id_punto_itin"]

        assert client.post(
            f"/api/m2/paradas/{par_tmp}/cerca-de",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "cod_parroquia": "CAT",
                "nombre_hito": "Casa Natal del Libertador",
                "distancia_m": 150.0,
            },
        ).status_code == 201

        # Prueba negativa RR-M2-09 vía HTTP 400 (Sirve_A con parada en mantenimiento)
        r_bad_sa = client.post(
            "/api/m2/paradas/BUS-CCS-BAR/sirve-a",
            json={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": "Circuito Casco Historico Inclusivo"},
        )
        assert r_bad_sa.status_code == 400 and "RR-M2-09" in r_bad_sa.text
        print("  [PASS] RF-CRUD-06 (Paradas + Adyacente_A + Cerca_De + rechazo 400 RR-M2-09)")

        # CRUD Ruta + Itinerario_Paso + Recorre_Tramo + Sirve_A (RF-CRUD-07)
        r_rc = client.post(
            "/api/m2/rutas",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "duracion_estimada": 45,
                "mejor_horario_inicio": "09:00:00",
                "nivel_dificultad": "Baja",
                "ambito": "Urbana",
                "tipo_ruta": "Fija",
                "experto_curador": "Curador API",
                "categorias": [1],
            },
        )
        assert r_rc.status_code == 201, r_rc.text

        # Prueba negativa RR-M2-02 (salto a paso 2 sin paso 1 -> HTTP 400)
        r_bad_paso = client.post(
            "/api/m2/rutas/pasos",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "nro_paso": 2,
                "tiempo_desde_anterior_min": 10,
                "id_punto_itin": 1,
            },
        )
        assert r_bad_paso.status_code == 400 and "RR-M2-02" in r_bad_paso.text

        assert client.post(
            "/api/m2/rutas/pasos",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "nro_paso": 1,
                "tiempo_desde_anterior_min": 0,
                "id_punto_itin": id_pit_tmp,
            },
        ).status_code == 201
        r_p2 = client.post(
            "/api/m2/rutas/pasos",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "nro_paso": 2,
                "tiempo_desde_anterior_min": 15,
                "id_punto_itin": 1,
            },
        )
        assert r_p2.status_code == 201 and r_p2.json()["tiempo_acumulado_min"] == 15

        assert client.post(
            "/api/m2/rutas/recorre-tramo",
            json={
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "nro_paso": 2,
                "cod_via": via_tmp,
                "orden_tramo": 1,
            },
        ).status_code == 201

        assert client.post(
            f"/api/m2/paradas/{par_tmp}/sirve-a",
            json={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": ruta_tmp},
        ).status_code == 201
        print("  [PASS] RF-CRUD-07 (Rutas + Pasos + tiempo_acumulado_min + Recorre_Tramo + Sirve_A + rechazo RR-M2-02)")

        # CRUD Historial + Historial_Paso (RF-CRUD-08)
        r_hc = client.post(
            "/api/m2/historiales",
            json={
                "fecha_hora_inicio": "2026-12-01T10:00:00",
                "fecha_hora_fin": None,
                "completado": False,
                "cod_estado": "DC",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_tmp,
                "id_usuario": 1,
            },
        )
        assert r_hc.status_code == 201, r_hc.text
        id_hist_tmp = r_hc.json()["id_recorrido"]

        # Prueba negativa TG_VALIDAR_HISTORIAL_PASO (llegada antes de inicio -> 400)
        assert client.post(
            f"/api/m2/historiales/{id_hist_tmp}/pasos",
            json={"nro_paso": 1, "fecha_hora_llegada": "2026-12-01T09:50:00", "id_punto_itin": id_pit_tmp},
        ).status_code == 400

        assert client.post(
            f"/api/m2/historiales/{id_hist_tmp}/pasos",
            json={"nro_paso": 1, "fecha_hora_llegada": "2026-12-01T10:05:00", "id_punto_itin": id_pit_tmp},
        ).status_code == 201
        r_hu = client.put(
            f"/api/m2/historiales/{id_hist_tmp}",
            json={"fecha_hora_fin": "2026-12-01T10:35:00", "completado": True},
        )
        assert r_hu.status_code == 200 and r_hu.json()["duracion_real"] == 35.0
        print("  [PASS] RF-CRUD-08 (Historial + Historial_Paso + duracion_real=35.0 min + rechazo TG_VALIDAR_HISTORIAL_PASO)")

        # Valor Agregado RF-VA-02 (POST /api/m2/ruteo-inclusivo/generar)
        r_va2 = client.post(
            "/api/m2/ruteo-inclusivo/generar",
            json={
                "cod_estado": "ME",
                "cod_municipio": "LIB",
                "nombre_ruta": ruta_va2,
                "id_usuario": 1,
                "ventana_min": 120,
                "nivel_min_accesibilidad": 4,
                "pendiente_max_pct": 8.0,
                "hora_inicio": "09:00:00",
                "modos_preferidos": ["BRT"],
                "max_hitos": 3,
            },
        )
        assert r_va2.status_code == 201, r_va2.text
        d_va2 = r_va2.json()
        assert d_va2["generada"] is True and d_va2["total_pasos"] >= 2
        print(f"  [PASS] RF-VA-02 Motor Ruteo Inclusivo -> pasos={d_va2['total_pasos']}, duracion={d_va2['duracion_calculada_min']} min")

    finally:
        # Limpieza estricta de todos los registros temporales de prueba
        if id_hist_tmp is not None:
            client.delete(f"/api/m2/historiales/{id_hist_tmp}")
        client.delete("/api/m2/rutas", params={"cod_estado": "ME", "cod_municipio": "LIB", "nombre_ruta": ruta_va2})
        client.delete("/api/m2/rutas", params={"cod_estado": "DC", "cod_municipio": "LIB", "nombre_ruta": ruta_tmp})
        client.delete(f"/api/m2/paradas/{par_tmp}")
        client.delete(f"/api/m2/tramos/{via_tmp}")
        client.delete(f"/api/m2/catalogos/condiciones/{cond_tmp}")
        client.delete(f"/api/m2/catalogos/modos/{modo_tmp}")

    # Confirmar que no quedaron registros temporales
    assert client.get("/api/m2/tramos").json()["total"] == 12
    assert client.get("/api/m2/paradas").json()["total"] == 9
    assert client.get("/api/m2/rutas").json()["total"] == 7
    assert client.get("/api/m2/historiales").json()["total"] == 3
    print("  [PASS] Limpieza E2E verificada: conteos intactos (12 tramos, 9 paradas, 7 rutas, 3 historiales)")


def main() -> None:
    print("============================================================================")
    print("VERIFICACIÓN INTEGRAL E2E DE API REST — MÓDULO 2 (Andrea Gamarra)")
    print("============================================================================")
    check_static_router_rules()
    run_api_tests()
    print("\n[SUCCESS] TODAS LAS PRUEBAS E2E DE LA API DEL MÓDULO 2 PASARON AL 100%.")


if __name__ == "__main__":
    main()
