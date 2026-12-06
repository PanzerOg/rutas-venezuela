"""
============================================================================
Archivo: tools/verify_api_m1.py
Módulo: Módulo 1 - Territorio, Hitos Turísticos y Realidad Aumentada
Autor responsable: José Alejandro Montes de Oca Tineo - C.I. 31.066.053
Descripción: Pruebas integrales E2E de los controladores FastAPI del Módulo 1,
             reglas de integridad en vivo, Visor RA, Reporte Estratégico y
             entrega del Frontend estático sin dejar datos residuales.
============================================================================
"""
from __future__ import annotations

import asyncio
import sys
from datetime import datetime
from pathlib import Path

from fastapi import HTTPException

REPO = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import FRONTEND_DIR, app, health_check  # noqa: E402
from app.routers import m1_patrimonio as m1  # noqa: E402


def expect_http_error(expected_status: int, label: str, fn):
    try:
        fn()
    except HTTPException as exc:
        assert exc.status_code == expected_status, (
            f"FALLO [{label}]: esperaba HTTP {expected_status}, obtuvo {exc.status_code} -> {exc.detail}"
        )
        return exc
    raise AssertionError(f"FALLO [{label}]: se esperaba HTTPException({expected_status}) pero tuvo exito.")


def run_api_tests():
    # 1. Verificación del montaje de FastAPI, Frontend estático y Healthcheck
    index_html = FRONTEND_DIR / "index.html"
    assert index_html.exists(), f"Falta {index_html}"
    assert "Rutas Venezuela" in index_html.read_text(encoding="utf-8")
    openapi_paths = set(app.openapi()["paths"].keys())
    assert "/api/health" in openapi_paths
    assert any(p.startswith("/api/m1/") for p in openapi_paths), "Rutas /api/m1/ no registradas en OpenAPI"
    print(f"[PASS] FastAPI OpenAPI ({len(openapi_paths)} endpoints) y frontend/index.html validos", flush=True)

    health = health_check()
    assert health["status"] == "ok"
    assert health["hitos_registrados"] == 30, f"Esperaba 30 hitos, obtuvo {health['hitos_registrados']}"
    assert health["modulos_activos"]["m1_patrimonio"] is True
    print("[PASS] /api/health:", health, flush=True)

    # 2. Listados paginados, ordenables y con búsqueda multicriterio
    checks = [
        ("estados", m1.list_estados(page=1, page_size=5, sort_by="cod_estado", sort_dir="asc", q=None), 10),
        ("municipios?q=Sucre", m1.list_municipios(page=1, page_size=10, sort_by=None, sort_dir="asc", cod_estado=None, q="Sucre"), 2),
        ("parroquias?q=San", m1.list_parroquias(page=1, page_size=10, sort_by=None, sort_dir="asc", cod_estado=None, cod_municipio=None, tipo_demarcacion=None, q="San"), 3),
        ("hitos", m1.list_hitos(page=1, page_size=10, sort_by="elevacion", sort_dir="desc", cod_estado=None, cod_municipio=None, cod_parroquia=None, estado_operativo=None, estado_conservacion=None, libre_acceso=None, id_categoria=None, q=None), 30),
        ("anclajes-ra?cod_estado=DC", m1.list_anclajes_ra(page=1, page_size=10, sort_by=None, sort_dir="asc", cod_estado="DC", cod_recurso_3d=None, tipo_recurso=None, nombre_hito=None, q=None), 5),
        ("eventos", m1.list_eventos(page=1, page_size=10, sort_by="fecha_inicio", sort_dir="asc", tipo_evento=None, cod_estado=None, q=None), 8),
    ]
    for label, data, min_total in checks:
        for k in ("items", "total", "page", "page_size", "total_pages", "sort_by", "sort_dir"):
            assert k in data, f"Falta clave '{k}' en {label}"
        assert data["total"] >= min_total, f"Esperaba >= {min_total} en {label}, obtuvo {data['total']}"
    print("[PASS] Paginado, ordenamiento dinámico y búsqueda de homónimos/hitos verificados", flush=True)

    # 3. Ciclo CRUD Territorio con limpieza (ZZ / Z01 / ZP1)
    m1.create_estado(m1.EstadoCreate(cod_estado="ZZ", nombre_estado="Estado Prueba API"))
    m1.update_estado("ZZ", m1.EstadoUpdate(nombre_estado="Estado Prueba Editado"))
    m1.create_municipio(m1.MunicipioCreate(cod_estado="ZZ", cod_municipio="Z01", nombre_municipio="Municipio Prueba"))
    m1.create_parroquia(
        m1.ParroquiaCreate(
            cod_estado="ZZ",
            cod_municipio="Z01",
            cod_parroquia="ZP1",
            nombre_parroquia="Parroquia Prueba",
            tipo_demarcacion="Mixta",
        )
    )
    m1.delete_parroquia("ZZ", "Z01", "ZP1")
    m1.delete_municipio("ZZ", "Z01")
    m1.delete_estado("ZZ")
    print("[PASS] Ciclo CRUD completo Estado -> Municipio -> Parroquia + limpieza", flush=True)

    # 4. Prueba negativa RR-M1-02 (Hito no libre acceso sin horario rechazado en COMMIT)
    exc_rr2 = expect_http_error(
        400,
        "RR-M1-02 rechazo diferido sin horario",
        lambda: m1.create_hito(
            m1.HitoCreate(
                cod_estado="DC",
                cod_municipio="LIB",
                cod_parroquia="CAT",
                nombre_hito="Hito Sin Horario Prueba",
                descripcion="Debe fallar RR-M1-02.",
                estado_operativo="Disponible",
                libre_acceso=False,
                estado_conservacion="Optimo",
                latitud=10.5065,
                longitud=-66.9142,
                elevacion=900.0,
                categorias=[1],
            )
        ),
    )
    assert "RR-M1-02" in exc_rr2.detail
    print("[PASS rechazo esperado] API Hito no libre sin horario:", exc_rr2.detail, flush=True)

    # 5. Ciclo CRUD completo Hito atómico + Ficha Integral + Categorías (RR-M1-04) + Limpieza
    m1.create_hito(
        m1.HitoCreate(
            cod_estado="DC",
            cod_municipio="LIB",
            cod_parroquia="CAT",
            nombre_hito="Catedral API Test",
            descripcion="Hito temporal para prueba E2E de API M1.",
            estado_operativo="Disponible",
            libre_acceso=False,
            estado_conservacion="Bueno",
            latitud=10.50655,
            longitud=-66.9142,
            elevacion=901.0,
            categorias=[1],
            dia_semana="Sabado",
            hora_apertura="09:00",
            hora_cierre="16:00",
        )
    )
    det = m1.get_hito_detalle(
        cod_estado="DC",
        cod_municipio="LIB",
        cod_parroquia="CAT",
        nombre_hito="Catedral API Test",
    )
    assert len(det["categorias"]) == 1
    assert len(det["horarios"]) == 1

    # Intentar borrar la única categoría debe disparar RR-M1-04 (HTTP 400)
    exc_rr4 = expect_http_error(
        400,
        "RR-M1-04 rechazo quitar ultima categoria",
        lambda: m1.remove_hito_categoria(
            cod_estado="DC",
            cod_municipio="LIB",
            cod_parroquia="CAT",
            nombre_hito="Catedral API Test",
            id_categoria=1,
        ),
    )
    assert "RR-M1-04" in exc_rr4.detail

    m1.update_hito(
        m1.HitoUpdate(
            cod_estado="DC",
            cod_municipio="LIB",
            cod_parroquia="CAT",
            nombre_hito="Catedral API Test",
            descripcion="Descripcion actualizada por PUT",
            estado_operativo="En restauracion",
            libre_acceso=False,
            estado_conservacion="Regular",
            latitud=10.50655,
            longitud=-66.9142,
            elevacion=902.5,
        )
    )
    m1.delete_hito(
        cod_estado="DC",
        cod_municipio="LIB",
        cod_parroquia="CAT",
        nombre_hito="Catedral API Test",
    )
    print("[PASS] Ciclo CRUD Hito atómico + Ficha Integral + RR-M1-04 + limpieza", flush=True)

    # 6. Pruebas negativas RN-M1-05 y Solapamiento horario
    exc_rn5 = expect_http_error(
        400,
        "RN-M1-05 sede cerrada permanentemente",
        lambda: m1.create_evento(
            m1.EventoCreate(
                titulo="Evento Prohibido Sede Cerrada",
                descripcion="Debe ser rechazado por RN-M1-05.",
                tipo_evento="Cultural",
                fecha_inicio=datetime.fromisoformat("2026-12-20T10:00:00"),
                fecha_fin=datetime.fromisoformat("2026-12-20T14:00:00"),
                cod_estado="BO",
                cod_municipio="ANG",
                cod_parroquia="CAT",
                nombre_hito="Plaza Bolivar",
            )
        ),
    )
    assert "RN-M1-05" in exc_rn5.detail
    print("[PASS rechazo esperado] API RN-M1-05:", exc_rn5.detail, flush=True)

    exc_sol = expect_http_error(
        400,
        "Solapamiento horario mismo dia",
        lambda: m1.create_horario(
            m1.HorarioCreate(
                cod_estado="DC",
                cod_municipio="LIB",
                cod_parroquia="CAT",
                nombre_hito="Casa Natal del Libertador",
                dia_semana="Martes",
                hora_apertura="11:00",
                hora_cierre="14:00",
            )
        ),
    )
    print("[PASS rechazo esperado] API Solapamiento horario:", exc_sol.detail, flush=True)

    # 7. CRUD Recurso 3D + Anclaje RA (SP_CLONAR_RECURSO_ANCLAJE) + limpieza
    m1.create_recurso_3d(
        m1.Recurso3DCreate(
            cod_recurso_3d="MOD3D_PRUEBA_API",
            tipo_recurso="Modelo 3D",
            descripcion="Modelo temporal de prueba E2E.",
        )
    )
    r_anc = m1.create_anclaje_ra(
        m1.AnclajeRACreate(
            cod_recurso_3d="MOD3D_PRUEBA_API",
            cod_estado="DC",
            cod_municipio="LIB",
            cod_parroquia="CAT",
            nombre_hito="Plaza Bolivar",
            latitud=10.50639,
            longitud=-66.91465,
            altitud_suelo=2.2,
            azimut=120.0,
            inclinacion=5.0,
            rotacion=0.0,
            radio_activacion_m=180.0,
            escala=1.0,
            hipervinculo_info="https://es.wikipedia.org/wiki/Plaza_Bol%C3%ADvar_de_Caracas",
        )
    )
    assert r_anc is not None, "create_anclaje_ra no devolvio registro"
    m1.delete_anclaje_ra(r_anc["id_anclaje"])
    m1.delete_recurso_3d("MOD3D_PRUEBA_API")
    print("[PASS] Ciclo CRUD Recurso 3D + SP_CLONAR_RECURSO_ANCLAJE + limpieza", flush=True)

    # 8. Visor RA, Consulta Patrimonial FDS, Reporte KPIs y CSV
    visor = m1.consultar_visor_ra(latitud=10.5062, longitud=-66.91461, elevacion=2.0, radio_extra_m=0.0)
    v_items = visor["items"]
    assert len(v_items) >= 3, f"Esperaba >=3 anclajes cercanos, obtuvo {len(v_items)}"
    dists = [it["distancia_3d_m"] for it in v_items]
    assert dists == sorted(dists), "Visor RA debe venir ordenado por distancia_3d_m ASC"
    print(f"[PASS] /api/m1/visor-ra devolvio {len(v_items)} anclajes ordenados 3D", flush=True)

    fds = m1.consulta_patrimonial_fds(page=1, page_size=10, sort_by=None, sort_dir="asc", cod_estado=None, dia_semana=None, q=None)
    assert fds["total"] > 0
    print(f"[PASS] /api/m1/consultas/patrimonial-fds: {fds['total']} turnos FDS", flush=True)

    rep = m1.get_reporte_inventario_patrimonial(
        page=1, page_size=10, sort_by=None, sort_dir="asc",
        cod_estado=None, cod_municipio=None, cod_parroquia=None,
        estado_operativo=None, estado_conservacion=None,
        libre_acceso=None, id_categoria=None, q=None,
    )
    kpis = rep["kpis"]
    assert kpis is not None, "Reporte no devolvio KPIs"
    assert kpis["total_hitos"] == 30
    assert rep["total"] == 30

    csv_resp = m1.export_reporte_inventario_csv(
        cod_estado=None, cod_municipio=None, cod_parroquia=None,
        estado_operativo=None, estado_conservacion=None,
        libre_acceso=None, id_categoria=None, q=None,
    )
    assert "text/csv" in (csv_resp.media_type or "")

    async def _read_csv_body(resp_obj):
        parts = []
        async for chunk in resp_obj.body_iterator:
            parts.append(chunk.decode("utf-8") if isinstance(chunk, bytes) else chunk)
        return "".join(parts)

    csv_text = asyncio.run(_read_csv_body(csv_resp))
    lines = [ln for ln in csv_text.splitlines() if ln.strip()]
    assert len(lines) == 31, f"Esperaba 1 cabecera + 30 filas CSV, obtuvo {len(lines)}"
    print(f"[PASS] Reporte Estratégico M1 (30 hitos KPI) + CSV ({len(lines)} líneas)", flush=True)

    # 9. Confirmación final sin datos residuales
    final_health = health_check()
    assert final_health["hitos_registrados"] == 30
    print("\nTODAS LAS PRUEBAS E2E DE API Y FRONTEND M1 PASARON (BD LIMPIA CON 30 HITOS).", flush=True)


if __name__ == "__main__":
    run_api_tests()
