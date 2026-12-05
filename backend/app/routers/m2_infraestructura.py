"""
============================================================================
Archivo: backend/app/routers/m2_infraestructura.py
Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
Descripción: Endpoints REST para RF-CRUD-05..08, Consultas Complejas de
             Transbordo (5 km) y Movilidad Accesible, Valor Agregado RF-VA-02
             (Motor de Ruteo Inclusivo) y Reporte Estratégico M2 (JSON + CSV)
             usando exclusivamente SQL puro (psycopg2) y rutinas PL/pgSQL.
             Cero ORM, cero SELECT * y cero subconsultas en SELECT/FROM.
============================================================================
"""
from __future__ import annotations

import csv
import io
from datetime import datetime, time
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.db import get_auth_context, get_db_cursor, paginate_query, serialize_row, serialize_rows

router = APIRouter(
    prefix="/api/m2",
    tags=["Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales"],
)


# ============================================================================
# ESQUEMAS PYDANTIC DE ENTRADA
# ============================================================================


class CondicionCreate(BaseModel):
    cod_condicion: str = Field(..., min_length=1, max_length=20)
    descripcion: str = Field(..., min_length=1, max_length=120)


class CondicionUpdate(BaseModel):
    descripcion: str = Field(..., min_length=1, max_length=120)


class ModoCreate(BaseModel):
    cod_modo: str = Field(..., min_length=1, max_length=20)
    nombre_modo: str = Field(..., min_length=1, max_length=80)


class ModoUpdate(BaseModel):
    nombre_modo: str = Field(..., min_length=1, max_length=80)


class TramoCreate(BaseModel):
    cod_via: str = Field(..., min_length=1, max_length=30)
    nombre_via: str = Field(..., min_length=1, max_length=150)
    tipo_via: Literal["Calle", "Avenida", "Bulevar", "Camineria", "Sendero", "Puente", "Escalinata"]
    longitud_m: float = Field(..., gt=0)
    estado_via: Literal["Operativa", "Restringida", "Cierre total"] = "Operativa"
    accesible_mov_reducida: bool = True
    lat_ini: float = Field(..., ge=-90, le=90)
    lon_ini: float = Field(..., ge=-180, le=180)
    elev_ini: float = Field(..., ge=0)
    lat_fin: float = Field(..., ge=-90, le=90)
    lon_fin: float = Field(..., ge=-180, le=180)
    elev_fin: float = Field(..., ge=0)
    condiciones: list[str] = Field(default_factory=list)
    modos: list[str] = Field(default_factory=list)


class TramoUpdate(BaseModel):
    nombre_via: str = Field(..., min_length=1, max_length=150)
    tipo_via: Literal["Calle", "Avenida", "Bulevar", "Camineria", "Sendero", "Puente", "Escalinata"]
    longitud_m: float = Field(..., gt=0)
    estado_via: Literal["Operativa", "Restringida", "Cierre total"]
    accesible_mov_reducida: bool
    lat_ini: float = Field(..., ge=-90, le=90)
    lon_ini: float = Field(..., ge=-180, le=180)
    elev_ini: float = Field(..., ge=0)
    lat_fin: float = Field(..., ge=-90, le=90)
    lon_fin: float = Field(..., ge=-180, le=180)
    elev_fin: float = Field(..., ge=0)
    condiciones: list[str] | None = None
    modos: list[str] | None = None


class ParadaCreate(BaseModel):
    cod_terminal: str = Field(..., min_length=1, max_length=30)
    nombre_parada: str = Field(..., min_length=1, max_length=150)
    cod_modo: str = Field(..., min_length=1, max_length=20)
    tarifa_basica: float = Field(..., ge=0)
    nivel_accesibilidad: int = Field(..., ge=0, le=5)
    hora_apertura: time
    hora_cierre: time
    estado_disponibilidad: Literal["Activa", "En mantenimiento", "Fuera de servicio"] = "Activa"
    frecuencia_min: int = Field(..., gt=0)
    aforo_max: int = Field(..., gt=0)
    latitud: float = Field(..., ge=-90, le=90)
    longitud: float = Field(..., ge=-180, le=180)
    elevacion: float = Field(..., ge=0)
    techo: bool = False
    iluminacion_nocturna: bool = False
    taquilla: bool = False
    vigilancia: bool = False
    estac_transferencia: bool = False
    resguardo_bicicletas: bool = False
    cod_vias: list[str] = Field(..., min_length=1)


class ParadaUpdate(BaseModel):
    nombre_parada: str = Field(..., min_length=1, max_length=150)
    cod_modo: str = Field(..., min_length=1, max_length=20)
    tarifa_basica: float = Field(..., ge=0)
    nivel_accesibilidad: int = Field(..., ge=0, le=5)
    hora_apertura: time
    hora_cierre: time
    estado_disponibilidad: Literal["Activa", "En mantenimiento", "Fuera de servicio"]
    frecuencia_min: int = Field(..., gt=0)
    aforo_max: int = Field(..., gt=0)
    latitud: float = Field(..., ge=-90, le=90)
    longitud: float = Field(..., ge=-180, le=180)
    elevacion: float = Field(..., ge=0)
    techo: bool = False
    iluminacion_nocturna: bool = False
    taquilla: bool = False
    vigilancia: bool = False
    estac_transferencia: bool = False
    resguardo_bicicletas: bool = False
    cod_vias: list[str] | None = None


class AdyacenteCreate(BaseModel):
    cod_via: str = Field(..., min_length=1, max_length=30)


class CercaDeCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    cod_parroquia: str = Field(..., min_length=1, max_length=10)
    nombre_hito: str = Field(..., min_length=1, max_length=150)
    distancia_m: float = Field(..., gt=0)


class SirveACreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)


class RutaCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    duracion_estimada: int = Field(..., gt=0)
    mejor_horario_inicio: time
    nivel_dificultad: Literal["Baja", "Media", "Alta", "Extrema"]
    ambito: Literal["Urbana", "Rural", "Mixta"]
    tipo_ruta: Literal["Fija", "Dinamica"]
    experto_curador: str | None = Field(default=None, max_length=120)
    id_usuario: int | None = None
    categorias: list[int] = Field(default_factory=list)
    modos_preferidos: list[str] = Field(default_factory=list)


class RutaUpdate(BaseModel):
    duracion_estimada: int = Field(..., gt=0)
    mejor_horario_inicio: time
    nivel_dificultad: Literal["Baja", "Media", "Alta", "Extrema"]
    ambito: Literal["Urbana", "Rural", "Mixta"]
    experto_curador: str | None = Field(default=None, max_length=120)
    categorias: list[int] | None = None
    modos_preferidos: list[str] | None = None


class ItinerarioPasoCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    nro_paso: int = Field(..., ge=1)
    tiempo_desde_anterior_min: int = Field(..., ge=0)
    id_punto_itin: int = Field(..., ge=1)


class RecorreTramoCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    nro_paso: int = Field(..., ge=1)
    cod_via: str = Field(..., min_length=1, max_length=30)
    orden_tramo: int = Field(..., ge=1)


class RutaCategoriaCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    id_categoria: int = Field(..., ge=1)


class PrefiereModoCreate(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    cod_modo: str = Field(..., min_length=1, max_length=20)


class HistorialCreate(BaseModel):
    fecha_hora_inicio: datetime
    fecha_hora_fin: datetime | None = None
    completado: bool = False
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    id_usuario: int = Field(..., ge=1)


class HistorialUpdate(BaseModel):
    fecha_hora_fin: datetime | None = None
    completado: bool


class HistorialPasoCreate(BaseModel):
    nro_paso: int = Field(..., ge=1)
    fecha_hora_llegada: datetime
    id_punto_itin: int = Field(..., ge=1)


class RuteoInclusivoRequest(BaseModel):
    cod_estado: str = Field(..., min_length=1, max_length=6)
    cod_municipio: str = Field(..., min_length=1, max_length=10)
    nombre_ruta: str = Field(..., min_length=1, max_length=150)
    id_usuario: int = Field(..., ge=1)
    ventana_min: int = Field(..., ge=20, le=720)
    nivel_min_accesibilidad: int = Field(default=4, ge=0, le=5)
    pendiente_max_pct: float = Field(default=8.0, gt=0, le=50.0)
    hora_inicio: time = Field(default=time(9, 0))
    modos_preferidos: list[str] | None = None
    max_hitos: int = Field(default=4, ge=1, le=12)


# ============================================================================
# AUXILIARES DE FILTRADO PARA REPORTE ESTRATÉGICO M2
# ============================================================================


def _reporte_transbordos_filter_parts(
    cod_modo: str | None,
    nivel_min_accesibilidad: int | None,
    estado_disponibilidad: str | None,
    estado_via_adyacente: str | None,
    iluminacion_nocturna: bool | None,
    q: str | None,
) -> tuple[str, dict]:
    clauses: list[str] = ["1 = 1"]
    params: dict = {}

    if cod_modo:
        clauses.append("v.cod_modo = %(cod_modo)s")
        params["cod_modo"] = cod_modo
    if nivel_min_accesibilidad is not None:
        clauses.append("v.nivel_accesibilidad >= %(nivel_min_accesibilidad)s")
        params["nivel_min_accesibilidad"] = nivel_min_accesibilidad
    if estado_disponibilidad:
        clauses.append("v.estado_disponibilidad = %(estado_disponibilidad)s")
        params["estado_disponibilidad"] = estado_disponibilidad
    if estado_via_adyacente:
        clauses.append("v.estado_via_adyacente = %(estado_via_adyacente)s")
        params["estado_via_adyacente"] = estado_via_adyacente
    if iluminacion_nocturna is not None:
        clauses.append("v.iluminacion_nocturna = %(iluminacion_nocturna)s")
        params["iluminacion_nocturna"] = iluminacion_nocturna
    if q:
        clauses.append(
            "(v.cod_terminal ILIKE %(q)s OR v.nombre_parada ILIKE %(q)s OR v.modalidad ILIKE %(q)s)"
        )
        params["q"] = f"%{q.strip()}%"

    from_where = f"VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS v WHERE {' AND '.join(clauses)}"
    return from_where, params


def _assert_ruta_writable(cur, cod_estado: str, cod_municipio: str, nombre_ruta: str) -> None:
    auth = get_auth_context()
    if auth is None or auth["perfil"] == "Admin":
        return
    cur.execute(
        """
        SELECT r.tipo_ruta, rd.id_usuario AS id_creador
        FROM Ruta r
        LEFT JOIN Ruta_Dinamica rd
            ON rd.cod_estado = r.cod_estado
           AND rd.cod_municipio = r.cod_municipio
           AND rd.nombre_ruta = r.nombre_ruta
        WHERE r.cod_estado = %(cod_estado)s
          AND r.cod_municipio = %(cod_municipio)s
          AND r.nombre_ruta = %(nombre_ruta)s;
        """,
        {"cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta},
    )
    row = cur.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail=f"Ruta '{nombre_ruta}' no encontrada.")
    if auth["perfil"] == "Ente" and row["tipo_ruta"] != "Fija":
        raise HTTPException(status_code=403, detail="Un Ente público solo puede modificar o eliminar rutas fijas curadas.")
    if auth["perfil"] == "Visitante":
        if row["tipo_ruta"] != "Dinamica" or row["id_creador"] != auth["id_usuario"]:
            raise HTTPException(status_code=403, detail="Solo puedes modificar o eliminar tus propias rutas dinámicas.")


def _assert_historial_writable(cur, id_recorrido: int) -> None:
    auth = get_auth_context()
    if auth is None or auth["perfil"] != "Visitante":
        return
    cur.execute(
        "SELECT id_usuario FROM Historial_Recorrido WHERE id_recorrido = %(id)s;",
        {"id": id_recorrido},
    )
    row = cur.fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail=f"Historial {id_recorrido} no encontrado.")
    if row["id_usuario"] != auth["id_usuario"]:
        raise HTTPException(status_code=403, detail="Solo puedes modificar o eliminar tus propios historiales de recorrido.")


# ============================================================================
# 1. CATÁLOGOS AUXILIARES (CONDICION_TERRENO, MODO_TRANSPORTE Y SELECTORES)
# ============================================================================


@router.get("/catalogos/auxiliares")
def get_catalogos_auxiliares():
    """Catálogos ligeros para poblar selectores del Frontend M2 sin subconsultas."""
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT m.cod_estado, e.nombre_estado, m.cod_municipio, m.nombre_municipio
            FROM Municipio m
            JOIN Estado e ON e.cod_estado = m.cod_estado
            ORDER BY e.nombre_estado, m.nombre_municipio;
            """
        )
        municipios = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT cod_estado, cod_municipio, cod_parroquia, nombre_hito, estado_operativo, id_punto_itin
            FROM Hito_Turistico
            ORDER BY cod_estado, nombre_hito;
            """
        )
        hitos = serialize_rows(cur.fetchall())

        cur.execute("SELECT id_categoria, nombre_categoria FROM Categoria ORDER BY nombre_categoria;")
        categorias = serialize_rows(cur.fetchall())

        cur.execute("SELECT cod_condicion, descripcion FROM Condicion_Terreno ORDER BY cod_condicion;")
        condiciones = serialize_rows(cur.fetchall())

        cur.execute("SELECT cod_modo, nombre_modo FROM Modo_Transporte ORDER BY cod_modo;")
        modos = serialize_rows(cur.fetchall())

        cur.execute("SELECT cod_via, nombre_via, estado_via FROM Tramo_Via ORDER BY cod_via;")
        tramos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT pt.cod_terminal, pt.nombre_parada, pt.cod_modo, mt.nombre_modo AS modalidad,
                   pt.estado_disponibilidad, pt.id_punto_itin
            FROM Parada_Transporte pt
            JOIN Modo_Transporte mt ON mt.cod_modo = pt.cod_modo
            ORDER BY pt.cod_terminal;
            """
        )
        paradas = serialize_rows(cur.fetchall())

        auth = get_auth_context()
        if auth is None or auth["perfil"] == "Admin":
            cur.execute("SELECT id_usuario, doc_identidad, nombres, apellidos FROM Visitante ORDER BY id_usuario;")
            visitantes = serialize_rows(cur.fetchall())
        elif auth["perfil"] == "Visitante":
            visitantes = [
                {
                    "id_usuario": auth["id_usuario"],
                    "doc_identidad": f"ID {auth['id_usuario']}",
                    "nombres": auth.get("nombre", "Visitante"),
                    "apellidos": "",
                }
            ]
        else:
            visitantes = []

    return {
        "municipios": municipios,
        "hitos": hitos,
        "categorias": categorias,
        "condiciones": condiciones,
        "modos": modos,
        "tramos": tramos,
        "paradas": paradas,
        "visitantes": visitantes,
    }


@router.get("/catalogos/condiciones")
def list_condiciones(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "asc",
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}
    if q:
        clauses.append("(cod_condicion ILIKE %(q)s OR descripcion ILIKE %(q)s)")
        params["q"] = f"%{q.strip()}%"

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"Condicion_Terreno WHERE {' AND '.join(clauses)}",
            select_cols="cod_condicion, descripcion",
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort={"cod_condicion": "cod_condicion", "descripcion": "descripcion"},
            default_sort="cod_condicion",
            page=page,
            page_size=page_size,
        )


@router.post("/catalogos/condiciones", status_code=status.HTTP_201_CREATED)
def create_condicion(payload: CondicionCreate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Condicion_Terreno (cod_condicion, descripcion)
            VALUES (%(cod_condicion)s, %(descripcion)s)
            RETURNING cod_condicion, descripcion;
            """,
            payload.model_dump(),
        )
        return serialize_row(cur.fetchone())


@router.put("/catalogos/condiciones/{cod_condicion}")
def update_condicion(cod_condicion: str, payload: CondicionUpdate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE Condicion_Terreno
            SET descripcion = %(descripcion)s
            WHERE cod_condicion = %(cod_condicion)s
            RETURNING cod_condicion, descripcion;
            """,
            {"cod_condicion": cod_condicion, "descripcion": payload.descripcion},
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Condición '{cod_condicion}' no encontrada.")
        return serialize_row(row)


@router.delete("/catalogos/condiciones/{cod_condicion}")
def delete_condicion(cod_condicion: str):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM Condicion_Terreno WHERE cod_condicion = %(cod_condicion)s RETURNING cod_condicion;",
            {"cod_condicion": cod_condicion},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Condición '{cod_condicion}' no encontrada.")
    return {"deleted": True, "cod_condicion": cod_condicion}


@router.get("/catalogos/modos")
def list_modos(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "asc",
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}
    if q:
        clauses.append("(cod_modo ILIKE %(q)s OR nombre_modo ILIKE %(q)s)")
        params["q"] = f"%{q.strip()}%"

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"Modo_Transporte WHERE {' AND '.join(clauses)}",
            select_cols="cod_modo, nombre_modo",
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort={"cod_modo": "cod_modo", "nombre_modo": "nombre_modo"},
            default_sort="cod_modo",
            page=page,
            page_size=page_size,
        )


@router.post("/catalogos/modos", status_code=status.HTTP_201_CREATED)
def create_modo(payload: ModoCreate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Modo_Transporte (cod_modo, nombre_modo)
            VALUES (%(cod_modo)s, %(nombre_modo)s)
            RETURNING cod_modo, nombre_modo;
            """,
            payload.model_dump(),
        )
        return serialize_row(cur.fetchone())


@router.put("/catalogos/modos/{cod_modo}")
def update_modo(cod_modo: str, payload: ModoUpdate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            UPDATE Modo_Transporte
            SET nombre_modo = %(nombre_modo)s
            WHERE cod_modo = %(cod_modo)s
            RETURNING cod_modo, nombre_modo;
            """,
            {"cod_modo": cod_modo, "nombre_modo": payload.nombre_modo},
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Modo de transporte '{cod_modo}' no encontrado.")
        return serialize_row(row)


@router.delete("/catalogos/modos/{cod_modo}")
def delete_modo(cod_modo: str):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM Modo_Transporte WHERE cod_modo = %(cod_modo)s RETURNING cod_modo;",
            {"cod_modo": cod_modo},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Modo de transporte '{cod_modo}' no encontrado.")
    return {"deleted": True, "cod_modo": cod_modo}


# ============================================================================
# 2. RF-CRUD-05: RED DE TRAMOS VIALES (TRAMO_VIA, TRAMO_CONDICION, TRAMO_MODO)
# ============================================================================


@router.get("/tramos")
def list_tramos(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "asc",
    tipo_via: str | None = None,
    estado_via: str | None = None,
    accesible_mov_reducida: bool | None = None,
    cod_condicion: str | None = None,
    cod_modo: str | None = None,
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}

    if tipo_via:
        clauses.append("v.tipo_via = %(tipo_via)s")
        params["tipo_via"] = tipo_via
    if estado_via:
        clauses.append("v.estado_via = %(estado_via)s")
        params["estado_via"] = estado_via
    if accesible_mov_reducida is not None:
        clauses.append("v.accesible_mov_reducida = %(accesible_mov_reducida)s")
        params["accesible_mov_reducida"] = accesible_mov_reducida
    if cod_condicion:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM Tramo_Condicion tc
                WHERE tc.cod_via = v.cod_via AND tc.cod_condicion = %(cod_condicion)s
            )"""
        )
        params["cod_condicion"] = cod_condicion
    if cod_modo:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM Tramo_Modo tm
                WHERE tm.cod_via = v.cod_via AND tm.cod_modo = %(cod_modo)s
            )"""
        )
        params["cod_modo"] = cod_modo
    if q:
        clauses.append(
            "(v.cod_via ILIKE %(q)s OR v.nombre_via ILIKE %(q)s OR v.condiciones_terreno ILIKE %(q)s)"
        )
        params["q"] = f"%{q.strip()}%"

    select_cols = (
        "v.cod_via, v.nombre_via, v.tipo_via, v.longitud_m, v.estado_via, "
        "v.accesible_mov_reducida, v.lat_ini, v.lon_ini, v.elev_ini, "
        "v.lat_fin, v.lon_fin, v.elev_fin, v.desnivel_m, v.pendiente_pct, "
        "v.id_elem_afectable, v.condiciones_terreno, v.modos_admitidos"
    )
    allowed_sort = {
        "cod_via": "v.cod_via",
        "nombre_via": "v.nombre_via",
        "tipo_via": "v.tipo_via",
        "longitud_m": "v.longitud_m",
        "estado_via": "v.estado_via",
        "desnivel_m": "v.desnivel_m",
        "pendiente_pct": "v.pendiente_pct",
    }

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"VW_M2_TRAMOS_VIA_DETALLE v WHERE {' AND '.join(clauses)}",
            select_cols=select_cols,
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort=allowed_sort,
            default_sort="cod_via",
            page=page,
            page_size=page_size,
        )


@router.get("/tramos/{cod_via}")
def get_tramo(cod_via: str):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_via, nombre_via, tipo_via, longitud_m, estado_via,
                accesible_mov_reducida, lat_ini, lon_ini, elev_ini,
                lat_fin, lon_fin, elev_fin, desnivel_m, pendiente_pct,
                id_elem_afectable, condiciones_terreno, modos_admitidos
            FROM VW_M2_TRAMOS_VIA_DETALLE
            WHERE cod_via = %(cod_via)s;
            """,
            {"cod_via": cod_via},
        )
        tramo = cur.fetchone()
        if tramo is None:
            raise HTTPException(status_code=404, detail=f"Tramo vial '{cod_via}' no encontrado.")

        cur.execute(
            """
            SELECT cod_via, longitud_m, desnivel_m, pendiente_pct, clasificacion_pendiente
            FROM FN_DESNIVEL_TRAMO(%(cod_via)s);
            """,
            {"cod_via": cod_via},
        )
        perfil = cur.fetchone()

        cur.execute(
            """
            SELECT tc.cod_condicion, ct.descripcion
            FROM Tramo_Condicion tc
            JOIN Condicion_Terreno ct ON ct.cod_condicion = tc.cod_condicion
            WHERE tc.cod_via = %(cod_via)s
            ORDER BY tc.cod_condicion;
            """,
            {"cod_via": cod_via},
        )
        condiciones = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT tm.cod_modo, mt.nombre_modo
            FROM Tramo_Modo tm
            JOIN Modo_Transporte mt ON mt.cod_modo = tm.cod_modo
            WHERE tm.cod_via = %(cod_via)s
            ORDER BY tm.cod_modo;
            """,
            {"cod_via": cod_via},
        )
        modos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT pt.cod_terminal, pt.nombre_parada, pt.estado_disponibilidad
            FROM Adyacente_A ady
            JOIN Parada_Transporte pt ON pt.cod_terminal = ady.cod_terminal
            WHERE ady.cod_via = %(cod_via)s
            ORDER BY pt.cod_terminal;
            """,
            {"cod_via": cod_via},
        )
        paradas = serialize_rows(cur.fetchall())

    res = serialize_row(tramo)
    res["clasificacion_pendiente"] = perfil["clasificacion_pendiente"] if perfil else None
    res["condiciones"] = condiciones
    res["modos"] = modos
    res["paradas_adyacentes"] = paradas
    return res


@router.post("/tramos", status_code=status.HTTP_201_CREATED)
def create_tramo(payload: TramoCreate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
                %(cod_via)s, %(nombre_via)s, %(tipo_via)s, %(longitud_m)s,
                %(estado_via)s, %(accesible_mov_reducida)s,
                %(lat_ini)s, %(lon_ini)s, %(elev_ini)s,
                %(lat_fin)s, %(lon_fin)s, %(elev_fin)s,
                %(condiciones)s::VARCHAR[], %(modos)s::VARCHAR[], NULL
            );
            """,
            payload.model_dump(),
        )
        out = cur.fetchone()
    return get_tramo(payload.cod_via) | {"id_elem_afectable": out["p_id_elem_afectable"]}


@router.put("/tramos/{cod_via}")
def update_tramo(cod_via: str, payload: TramoUpdate):
    with get_db_cursor(commit=True) as cur:
        params = payload.model_dump(exclude={"condiciones", "modos"})
        params["cod_via"] = cod_via
        cur.execute(
            """
            UPDATE Tramo_Via
            SET nombre_via = %(nombre_via)s,
                tipo_via = %(tipo_via)s,
                longitud_m = %(longitud_m)s,
                estado_via = %(estado_via)s,
                accesible_mov_reducida = %(accesible_mov_reducida)s,
                lat_ini = %(lat_ini)s,
                lon_ini = %(lon_ini)s,
                elev_ini = %(elev_ini)s,
                lat_fin = %(lat_fin)s,
                lon_fin = %(lon_fin)s,
                elev_fin = %(elev_fin)s
            WHERE cod_via = %(cod_via)s
            RETURNING cod_via;
            """,
            params,
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Tramo vial '{cod_via}' no encontrado.")

        if payload.condiciones is not None:
            cur.execute("DELETE FROM Tramo_Condicion WHERE cod_via = %(cod_via)s;", {"cod_via": cod_via})
            for cod_c in payload.condiciones:
                cur.execute(
                    """
                    INSERT INTO Tramo_Condicion (cod_via, cod_condicion)
                    VALUES (%(cod_via)s, %(cod_condicion)s)
                    ON CONFLICT DO NOTHING;
                    """,
                    {"cod_via": cod_via, "cod_condicion": cod_c},
                )

        if payload.modos is not None:
            cur.execute("DELETE FROM Tramo_Modo WHERE cod_via = %(cod_via)s;", {"cod_via": cod_via})
            for cod_m in payload.modos:
                cur.execute(
                    """
                    INSERT INTO Tramo_Modo (cod_via, cod_modo)
                    VALUES (%(cod_via)s, %(cod_modo)s)
                    ON CONFLICT DO NOTHING;
                    """,
                    {"cod_via": cod_via, "cod_modo": cod_m},
                )
    return get_tramo(cod_via)


@router.delete("/tramos/{cod_via}")
def delete_tramo(cod_via: str):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM Tramo_Via WHERE cod_via = %(cod_via)s RETURNING id_elem_afectable;",
            {"cod_via": cod_via},
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Tramo vial '{cod_via}' no encontrado.")
        cur.execute(
            "DELETE FROM Elemento_Afectable WHERE id_elem_afectable = %(id)s;",
            {"id": row["id_elem_afectable"]},
        )
    return {"deleted": True, "cod_via": cod_via}


# ============================================================================
# 3. RF-CRUD-06: PARADAS DE TRANSPORTE (PARADA, ADYACENTE_A, CERCA_DE, SIRVE_A)
# ============================================================================


@router.get("/paradas")
def list_paradas(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "asc",
    cod_modo: str | None = None,
    estado_disponibilidad: str | None = None,
    nivel_min_accesibilidad: int | None = Query(default=None, ge=0, le=5),
    iluminacion_nocturna: bool | None = None,
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}

    if cod_modo:
        clauses.append("v.cod_modo = %(cod_modo)s")
        params["cod_modo"] = cod_modo
    if estado_disponibilidad:
        clauses.append("v.estado_disponibilidad = %(estado_disponibilidad)s")
        params["estado_disponibilidad"] = estado_disponibilidad
    if nivel_min_accesibilidad is not None:
        clauses.append("v.nivel_accesibilidad >= %(nivel_min_accesibilidad)s")
        params["nivel_min_accesibilidad"] = nivel_min_accesibilidad
    if iluminacion_nocturna is not None:
        clauses.append("v.iluminacion_nocturna = %(iluminacion_nocturna)s")
        params["iluminacion_nocturna"] = iluminacion_nocturna
    if q:
        clauses.append(
            "(v.cod_terminal ILIKE %(q)s OR v.nombre_parada ILIKE %(q)s OR v.modalidad ILIKE %(q)s)"
        )
        params["q"] = f"%{q.strip()}%"

    select_cols = (
        "v.cod_terminal, v.nombre_parada, v.cod_modo, v.modalidad, v.tarifa_basica, "
        "v.nivel_accesibilidad, v.hora_apertura, v.hora_cierre, v.estado_disponibilidad, "
        "v.frecuencia_min, v.aforo_max, v.latitud, v.longitud, v.elevacion, "
        "v.techo, v.iluminacion_nocturna, v.taquilla, v.vigilancia, "
        "v.estac_transferencia, v.resguardo_bicicletas, v.id_punto_itin, "
        "v.total_vias_adyacentes, v.tiene_via_cerrada, v.estado_via_adyacente, "
        "v.total_rutas_servidas, v.total_hitos_cercanos"
    )
    allowed_sort = {
        "cod_terminal": "v.cod_terminal",
        "nombre_parada": "v.nombre_parada",
        "modalidad": "v.modalidad",
        "nivel_accesibilidad": "v.nivel_accesibilidad",
        "frecuencia_min": "v.frecuencia_min",
        "aforo_max": "v.aforo_max",
        "tarifa_basica": "v.tarifa_basica",
        "estado_disponibilidad": "v.estado_disponibilidad",
    }

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"VW_M2_PARADAS_DETALLE v WHERE {' AND '.join(clauses)}",
            select_cols=select_cols,
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort=allowed_sort,
            default_sort="cod_terminal",
            page=page,
            page_size=page_size,
        )


@router.get("/paradas/{cod_terminal}")
def get_parada(cod_terminal: str):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_terminal, nombre_parada, cod_modo, modalidad, tarifa_basica,
                nivel_accesibilidad, hora_apertura, hora_cierre, estado_disponibilidad,
                frecuencia_min, aforo_max, latitud, longitud, elevacion,
                techo, iluminacion_nocturna, taquilla, vigilancia,
                estac_transferencia, resguardo_bicicletas, id_punto_itin,
                total_vias_adyacentes, tiene_via_cerrada, estado_via_adyacente,
                total_rutas_servidas, total_hitos_cercanos
            FROM VW_M2_PARADAS_DETALLE
            WHERE cod_terminal = %(cod_terminal)s;
            """,
            {"cod_terminal": cod_terminal},
        )
        parada = cur.fetchone()
        if parada is None:
            raise HTTPException(status_code=404, detail=f"Parada '{cod_terminal}' no encontrada.")

        cur.execute(
            """
            SELECT tv.cod_via, tv.nombre_via, tv.tipo_via, tv.estado_via, tv.accesible_mov_reducida
            FROM Adyacente_A ady
            JOIN Tramo_Via tv ON tv.cod_via = ady.cod_via
            WHERE ady.cod_terminal = %(cod_terminal)s
            ORDER BY tv.cod_via;
            """,
            {"cod_terminal": cod_terminal},
        )
        vias = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT cd.cod_estado, cd.cod_municipio, cd.cod_parroquia, cd.nombre_hito, cd.distancia_m,
                   h.estado_operativo
            FROM Cerca_De cd
            JOIN Hito_Turistico h
                ON h.cod_estado = cd.cod_estado
               AND h.cod_municipio = cd.cod_municipio
               AND h.cod_parroquia = cd.cod_parroquia
               AND h.nombre_hito = cd.nombre_hito
            WHERE cd.cod_terminal = %(cod_terminal)s
            ORDER BY cd.distancia_m ASC;
            """,
            {"cod_terminal": cod_terminal},
        )
        hitos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT sa.cod_estado, sa.cod_municipio, sa.nombre_ruta, r.tipo_ruta, r.nivel_dificultad
            FROM Sirve_A sa
            JOIN Ruta r
                ON r.cod_estado = sa.cod_estado
               AND r.cod_municipio = sa.cod_municipio
               AND r.nombre_ruta = sa.nombre_ruta
            WHERE sa.cod_terminal = %(cod_terminal)s
            ORDER BY sa.cod_estado, sa.nombre_ruta;
            """,
            {"cod_terminal": cod_terminal},
        )
        rutas = serialize_rows(cur.fetchall())

    res = serialize_row(parada)
    res["vias_adyacentes"] = vias
    res["hitos_cercanos"] = hitos
    res["rutas_servidas"] = rutas
    return res


@router.post("/paradas", status_code=status.HTTP_201_CREATED)
def create_parada(payload: ParadaCreate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            CALL SP_REGISTRAR_PARADA_COMPLETA(
                %(cod_terminal)s, %(nombre_parada)s, %(cod_modo)s, %(tarifa_basica)s,
                %(nivel_accesibilidad)s::SMALLINT, %(hora_apertura)s, %(hora_cierre)s,
                %(estado_disponibilidad)s, %(frecuencia_min)s, %(aforo_max)s,
                %(latitud)s, %(longitud)s, %(elevacion)s,
                %(techo)s, %(iluminacion_nocturna)s, %(taquilla)s,
                %(vigilancia)s, %(estac_transferencia)s, %(resguardo_bicicletas)s,
                %(cod_vias)s::VARCHAR[], NULL
            );
            """,
            payload.model_dump(),
        )
    return get_parada(payload.cod_terminal)


@router.put("/paradas/{cod_terminal}")
def update_parada(cod_terminal: str, payload: ParadaUpdate):
    with get_db_cursor(commit=True) as cur:
        params = payload.model_dump(exclude={"cod_vias"})
        params["cod_terminal"] = cod_terminal
        cur.execute(
            """
            UPDATE Parada_Transporte
            SET nombre_parada = %(nombre_parada)s,
                cod_modo = %(cod_modo)s,
                tarifa_basica = %(tarifa_basica)s,
                nivel_accesibilidad = %(nivel_accesibilidad)s,
                hora_apertura = %(hora_apertura)s,
                hora_cierre = %(hora_cierre)s,
                estado_disponibilidad = %(estado_disponibilidad)s,
                frecuencia_min = %(frecuencia_min)s,
                aforo_max = %(aforo_max)s,
                latitud = %(latitud)s,
                longitud = %(longitud)s,
                elevacion = %(elevacion)s,
                techo = %(techo)s,
                iluminacion_nocturna = %(iluminacion_nocturna)s,
                taquilla = %(taquilla)s,
                vigilancia = %(vigilancia)s,
                estac_transferencia = %(estac_transferencia)s,
                resguardo_bicicletas = %(resguardo_bicicletas)s
            WHERE cod_terminal = %(cod_terminal)s
            RETURNING cod_terminal;
            """,
            params,
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Parada '{cod_terminal}' no encontrada.")

        if payload.cod_vias is not None:
            cur.execute("DELETE FROM Adyacente_A WHERE cod_terminal = %(cod_terminal)s;", {"cod_terminal": cod_terminal})
            for via in payload.cod_vias:
                cur.execute(
                    """
                    INSERT INTO Adyacente_A (cod_terminal, cod_via)
                    VALUES (%(cod_terminal)s, %(cod_via)s)
                    ON CONFLICT DO NOTHING;
                    """,
                    {"cod_terminal": cod_terminal, "cod_via": via},
                )
    return get_parada(cod_terminal)


@router.delete("/paradas/{cod_terminal}")
def delete_parada(cod_terminal: str):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            "DELETE FROM Parada_Transporte WHERE cod_terminal = %(cod_terminal)s RETURNING id_punto_itin;",
            {"cod_terminal": cod_terminal},
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Parada '{cod_terminal}' no encontrada.")
        cur.execute(
            "DELETE FROM Punto_Itinerario WHERE id_punto_itin = %(id)s;",
            {"id": row["id_punto_itin"]},
        )
    return {"deleted": True, "cod_terminal": cod_terminal}


@router.post("/paradas/{cod_terminal}/vias", status_code=status.HTTP_201_CREATED)
def add_parada_via(cod_terminal: str, payload: AdyacenteCreate):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Adyacente_A (cod_terminal, cod_via)
            VALUES (%(cod_terminal)s, %(cod_via)s)
            RETURNING cod_terminal, cod_via;
            """,
            {"cod_terminal": cod_terminal, "cod_via": payload.cod_via},
        )
        return serialize_row(cur.fetchone())


@router.delete("/paradas/{cod_terminal}/vias/{cod_via}")
def remove_parada_via(cod_terminal: str, cod_via: str):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM Adyacente_A
            WHERE cod_terminal = %(cod_terminal)s AND cod_via = %(cod_via)s
            RETURNING cod_terminal, cod_via;
            """,
            {"cod_terminal": cod_terminal, "cod_via": cod_via},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Adyacente_A no encontrada.")
    return {"deleted": True, "cod_terminal": cod_terminal, "cod_via": cod_via}


@router.post("/paradas/{cod_terminal}/cerca-de", status_code=status.HTTP_201_CREATED)
def add_parada_cerca_de(cod_terminal: str, payload: CercaDeCreate):
    params = payload.model_dump() | {"cod_terminal": cod_terminal}
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Cerca_De (cod_terminal, cod_estado, cod_municipio, cod_parroquia, nombre_hito, distancia_m)
            VALUES (%(cod_terminal)s, %(cod_estado)s, %(cod_municipio)s, %(cod_parroquia)s, %(nombre_hito)s, %(distancia_m)s)
            RETURNING cod_terminal, cod_estado, cod_municipio, cod_parroquia, nombre_hito, distancia_m;
            """,
            params,
        )
        return serialize_row(cur.fetchone())


@router.delete("/paradas/{cod_terminal}/cerca-de")
def remove_parada_cerca_de(
    cod_terminal: str,
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    cod_parroquia: str = Query(...),
    nombre_hito: str = Query(...),
):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM Cerca_De
            WHERE cod_terminal = %(cod_terminal)s
              AND cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND cod_parroquia = %(cod_parroquia)s
              AND nombre_hito = %(nombre_hito)s
            RETURNING cod_terminal;
            """,
            {
                "cod_terminal": cod_terminal,
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "cod_parroquia": cod_parroquia,
                "nombre_hito": nombre_hito,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Cerca_De no encontrada.")
    return {"deleted": True, "cod_terminal": cod_terminal, "nombre_hito": nombre_hito}


@router.post("/paradas/{cod_terminal}/sirve-a", status_code=status.HTTP_201_CREATED)
def add_parada_sirve_a(cod_terminal: str, payload: SirveACreate):
    params = payload.model_dump() | {"cod_terminal": cod_terminal}
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Sirve_A (cod_estado, cod_municipio, nombre_ruta, cod_terminal)
            VALUES (%(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(cod_terminal)s)
            RETURNING cod_estado, cod_municipio, nombre_ruta, cod_terminal;
            """,
            params,
        )
        return serialize_row(cur.fetchone())


@router.delete("/paradas/{cod_terminal}/sirve-a")
def remove_parada_sirve_a(
    cod_terminal: str,
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
):
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            DELETE FROM Sirve_A
            WHERE cod_terminal = %(cod_terminal)s
              AND cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
            RETURNING cod_terminal;
            """,
            {
                "cod_terminal": cod_terminal,
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "nombre_ruta": nombre_ruta,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Sirve_A no encontrada.")
    return {"deleted": True, "cod_terminal": cod_terminal, "nombre_ruta": nombre_ruta}


# ============================================================================
# 4. RF-CRUD-07: RUTAS, ITINERARIOS, RECORRE_TRAMO, CATEGORÍAS Y PREFIERE_MODO
# ============================================================================


@router.get("/rutas")
def list_rutas(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "asc",
    cod_estado: str | None = None,
    cod_municipio: str | None = None,
    tipo_ruta: str | None = None,
    nivel_dificultad: str | None = None,
    ambito: str | None = None,
    id_categoria: int | None = None,
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}

    if cod_estado:
        clauses.append("v.cod_estado = %(cod_estado)s")
        params["cod_estado"] = cod_estado
    if cod_municipio:
        clauses.append("v.cod_municipio = %(cod_municipio)s")
        params["cod_municipio"] = cod_municipio
    if tipo_ruta:
        clauses.append("v.tipo_ruta = %(tipo_ruta)s")
        params["tipo_ruta"] = tipo_ruta
    if nivel_dificultad:
        clauses.append("v.nivel_dificultad = %(nivel_dificultad)s")
        params["nivel_dificultad"] = nivel_dificultad
    if ambito:
        clauses.append("v.ambito = %(ambito)s")
        params["ambito"] = ambito
    if id_categoria is not None:
        clauses.append(
            """EXISTS (
                SELECT 1 FROM Ruta_Categoria rc
                WHERE rc.cod_estado = v.cod_estado
                  AND rc.cod_municipio = v.cod_municipio
                  AND rc.nombre_ruta = v.nombre_ruta
                  AND rc.id_categoria = %(id_categoria)s
            )"""
        )
        params["id_categoria"] = id_categoria
    if q:
        clauses.append(
            "(v.nombre_ruta ILIKE %(q)s OR v.nombre_estado ILIKE %(q)s OR v.nombre_municipio ILIKE %(q)s)"
        )
        params["q"] = f"%{q.strip()}%"

    select_cols = (
        "v.cod_estado, v.nombre_estado, v.cod_municipio, v.nombre_municipio, "
        "v.origen_territorial, v.nombre_ruta, v.duracion_estimada, "
        "v.mejor_horario_inicio, v.nivel_dificultad, v.ambito, v.tipo_ruta, "
        "v.id_obj_evaluable, v.experto_curador, v.id_usuario_creador, "
        "v.categorias_lista, v.total_pasos, v.total_paradas_servidas"
    )
    allowed_sort = {
        "nombre_ruta": "v.nombre_ruta",
        "nombre_estado": "v.nombre_estado",
        "duracion_estimada": "v.duracion_estimada",
        "nivel_dificultad": "v.nivel_dificultad",
        "tipo_ruta": "v.tipo_ruta",
        "total_pasos": "v.total_pasos",
    }

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"VW_M2_RUTAS_CATALOGO v WHERE {' AND '.join(clauses)}",
            select_cols=select_cols,
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort=allowed_sort,
            default_sort="nombre_ruta",
            page=page,
            page_size=page_size,
        )


@router.get("/rutas/detalle")
def get_ruta_detalle(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
):
    pk = {"cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta}
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_estado, nombre_estado, cod_municipio, nombre_municipio,
                origen_territorial, nombre_ruta, duracion_estimada,
                mejor_horario_inicio, nivel_dificultad, ambito, tipo_ruta,
                id_obj_evaluable, experto_curador, id_usuario_creador,
                categorias_lista, total_pasos, total_paradas_servidas
            FROM VW_M2_RUTAS_CATALOGO
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s;
            """,
            pk,
        )
        ruta = cur.fetchone()
        if ruta is None:
            raise HTTPException(status_code=404, detail=f"Ruta '{nombre_ruta}' no encontrada en {cod_estado}/{cod_municipio}.")

        cur.execute(
            """
            SELECT
                nro_paso, tiempo_desde_anterior_min, tiempo_acumulado_min,
                id_punto_itin, tipo_punto, nombre_punto, cod_terminal,
                modalidad_parada, latitud, longitud, elevacion
            FROM VW_M2_ITINERARIO_PASOS_DETALLE
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
            ORDER BY nro_paso ASC;
            """,
            pk,
        )
        pasos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT rt.nro_paso, rt.orden_tramo, rt.cod_via, tv.nombre_via,
                   tv.estado_via, tv.accesible_mov_reducida, tv.desnivel_m, tv.pendiente_pct
            FROM Recorre_Tramo rt
            JOIN VW_M2_TRAMOS_VIA_DETALLE tv ON tv.cod_via = rt.cod_via
            WHERE rt.cod_estado = %(cod_estado)s
              AND rt.cod_municipio = %(cod_municipio)s
              AND rt.nombre_ruta = %(nombre_ruta)s
            ORDER BY rt.nro_paso ASC, rt.orden_tramo ASC;
            """,
            pk,
        )
        tramos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT rc.id_categoria, c.nombre_categoria
            FROM Ruta_Categoria rc
            JOIN Categoria c ON c.id_categoria = rc.id_categoria
            WHERE rc.cod_estado = %(cod_estado)s
              AND rc.cod_municipio = %(cod_municipio)s
              AND rc.nombre_ruta = %(nombre_ruta)s
            ORDER BY c.nombre_categoria;
            """,
            pk,
        )
        categorias = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT pm.cod_modo, mt.nombre_modo
            FROM Prefiere_Modo pm
            JOIN Modo_Transporte mt ON mt.cod_modo = pm.cod_modo
            WHERE pm.cod_estado = %(cod_estado)s
              AND pm.cod_municipio = %(cod_municipio)s
              AND pm.nombre_ruta = %(nombre_ruta)s
            ORDER BY pm.cod_modo;
            """,
            pk,
        )
        modos_preferidos = serialize_rows(cur.fetchall())

        cur.execute(
            """
            SELECT sa.cod_terminal, pt.nombre_parada, mt.nombre_modo AS modalidad,
                   pt.nivel_accesibilidad, pt.estado_disponibilidad
            FROM Sirve_A sa
            JOIN Parada_Transporte pt ON pt.cod_terminal = sa.cod_terminal
            JOIN Modo_Transporte mt ON mt.cod_modo = pt.cod_modo
            WHERE sa.cod_estado = %(cod_estado)s
              AND sa.cod_municipio = %(cod_municipio)s
              AND sa.nombre_ruta = %(nombre_ruta)s
            ORDER BY sa.cod_terminal;
            """,
            pk,
        )
        paradas_servidas = serialize_rows(cur.fetchall())

    res = serialize_row(ruta)
    res["pasos"] = pasos
    res["tramos_recorridos"] = tramos
    res["categorias"] = categorias
    res["modos_preferidos"] = modos_preferidos
    res["paradas_servidas"] = paradas_servidas
    return res


@router.post("/rutas", status_code=status.HTTP_201_CREATED)
def create_ruta(payload: RutaCreate):
    data = payload.model_dump()
    auth = get_auth_context()
    if auth is not None:
        if auth["perfil"] == "Ente" and payload.tipo_ruta != "Fija":
            raise HTTPException(status_code=403, detail="Un Ente público solo puede registrar rutas fijas curadas.")
        if auth["perfil"] == "Visitante":
            if payload.tipo_ruta != "Dinamica":
                raise HTTPException(status_code=403, detail="Un Visitante solo puede registrar rutas dinámicas.")
            data["id_usuario"] = auth["id_usuario"]

    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            CALL SP_REGISTRAR_RUTA_COMPLETA(
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s,
                %(duracion_estimada)s, %(mejor_horario_inicio)s,
                %(nivel_dificultad)s, %(ambito)s, %(tipo_ruta)s,
                %(experto_curador)s, %(id_usuario)s,
                %(categorias)s::INTEGER[], %(modos_preferidos)s::VARCHAR[], NULL
            );
            """,
            data,
        )
    return get_ruta_detalle(payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)


@router.put("/rutas")
def update_ruta(
    payload: RutaUpdate,
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
):
    pk = {"cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta}
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            UPDATE Ruta
            SET duracion_estimada = %(duracion_estimada)s,
                mejor_horario_inicio = %(mejor_horario_inicio)s,
                nivel_dificultad = %(nivel_dificultad)s,
                ambito = %(ambito)s
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
            RETURNING tipo_ruta;
            """,
            pk | payload.model_dump(exclude={"experto_curador", "categorias", "modos_preferidos"}),
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Ruta '{nombre_ruta}' no encontrada.")

        if row["tipo_ruta"] == "Fija" and payload.experto_curador is not None:
            cur.execute(
                """
                UPDATE Ruta_Fija
                SET experto_curador = %(experto_curador)s
                WHERE cod_estado = %(cod_estado)s
                  AND cod_municipio = %(cod_municipio)s
                  AND nombre_ruta = %(nombre_ruta)s;
                """,
                pk | {"experto_curador": payload.experto_curador},
            )

        if payload.categorias is not None:
            cur.execute(
                """
                DELETE FROM Ruta_Categoria
                WHERE cod_estado = %(cod_estado)s
                  AND cod_municipio = %(cod_municipio)s
                  AND nombre_ruta = %(nombre_ruta)s;
                """,
                pk,
            )
            for id_cat in payload.categorias:
                cur.execute(
                    """
                    INSERT INTO Ruta_Categoria (cod_estado, cod_municipio, nombre_ruta, id_categoria)
                    VALUES (%(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(id_categoria)s)
                    ON CONFLICT DO NOTHING;
                    """,
                    pk | {"id_categoria": id_cat},
                )

        if row["tipo_ruta"] == "Dinamica" and payload.modos_preferidos is not None:
            cur.execute(
                """
                DELETE FROM Prefiere_Modo
                WHERE cod_estado = %(cod_estado)s
                  AND cod_municipio = %(cod_municipio)s
                  AND nombre_ruta = %(nombre_ruta)s;
                """,
                pk,
            )
            for cod_m in payload.modos_preferidos:
                cur.execute(
                    """
                    INSERT INTO Prefiere_Modo (cod_estado, cod_municipio, nombre_ruta, cod_modo)
                    VALUES (%(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(cod_modo)s)
                    ON CONFLICT DO NOTHING;
                    """,
                    pk | {"cod_modo": cod_m},
                )

    return get_ruta_detalle(cod_estado, cod_municipio, nombre_ruta)


@router.delete("/rutas")
def delete_ruta(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            DELETE FROM Ruta
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
            RETURNING id_obj_evaluable;
            """,
            {"cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta},
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail=f"Ruta '{nombre_ruta}' no encontrada.")
        cur.execute(
            "DELETE FROM Objeto_Evaluable WHERE id_obj_evaluable = %(id)s;",
            {"id": row["id_obj_evaluable"]},
        )
    return {"deleted": True, "cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta}


@router.get("/rutas/pasos")
def list_pasos_ruta(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_estado, cod_municipio, nombre_ruta, tipo_ruta,
                nro_paso, tiempo_desde_anterior_min, tiempo_acumulado_min,
                id_punto_itin, tipo_punto, nombre_punto, cod_terminal,
                modalidad_parada, latitud, longitud, elevacion
            FROM VW_M2_ITINERARIO_PASOS_DETALLE
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
            ORDER BY nro_paso ASC;
            """,
            {"cod_estado": cod_estado, "cod_municipio": cod_municipio, "nombre_ruta": nombre_ruta},
        )
        return {"items": serialize_rows(cur.fetchall())}


@router.post("/rutas/pasos", status_code=status.HTTP_201_CREATED)
def add_paso_ruta(payload: ItinerarioPasoCreate):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)
        cur.execute(
            """
            INSERT INTO Itinerario_Paso (
                cod_estado, cod_municipio, nombre_ruta,
                nro_paso, tiempo_desde_anterior_min, id_punto_itin
            ) VALUES (
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s,
                %(nro_paso)s, %(tiempo_desde_anterior_min)s, %(id_punto_itin)s
            )
            RETURNING cod_estado, cod_municipio, nombre_ruta, nro_paso, tiempo_desde_anterior_min, id_punto_itin;
            """,
            payload.model_dump(),
        )
        row = serialize_row(cur.fetchone())
        cur.execute(
            """
            SELECT FN_TIEMPO_ACUMULADO_PASO(
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(nro_paso)s
            ) AS tiempo_acumulado_min;
            """,
            payload.model_dump(),
        )
        row["tiempo_acumulado_min"] = int(cur.fetchone()["tiempo_acumulado_min"])
        return row


@router.delete("/rutas/pasos")
def delete_paso_ruta(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
    nro_paso: int = Query(..., ge=1),
):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            DELETE FROM Itinerario_Paso
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
              AND nro_paso = %(nro_paso)s
            RETURNING nro_paso;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "nombre_ruta": nombre_ruta,
                "nro_paso": nro_paso,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Paso {nro_paso} no encontrado en '{nombre_ruta}'.")
    return {"deleted": True, "nombre_ruta": nombre_ruta, "nro_paso": nro_paso}


@router.post("/rutas/recorre-tramo", status_code=status.HTTP_201_CREATED)
def add_recorre_tramo(payload: RecorreTramoCreate):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)
        cur.execute(
            """
            INSERT INTO Recorre_Tramo (
                cod_estado, cod_municipio, nombre_ruta, nro_paso, cod_via, orden_tramo
            ) VALUES (
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s,
                %(nro_paso)s, %(cod_via)s, %(orden_tramo)s
            )
            RETURNING cod_estado, cod_municipio, nombre_ruta, nro_paso, cod_via, orden_tramo;
            """,
            payload.model_dump(),
        )
        return serialize_row(cur.fetchone())


@router.delete("/rutas/recorre-tramo")
def delete_recorre_tramo(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
    nro_paso: int = Query(..., ge=1),
    cod_via: str = Query(...),
):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            DELETE FROM Recorre_Tramo
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
              AND nro_paso = %(nro_paso)s
              AND cod_via = %(cod_via)s
            RETURNING cod_via;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "nombre_ruta": nombre_ruta,
                "nro_paso": nro_paso,
                "cod_via": cod_via,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Recorre_Tramo no encontrada.")
    return {"deleted": True, "nombre_ruta": nombre_ruta, "nro_paso": nro_paso, "cod_via": cod_via}


@router.post("/rutas/categorias", status_code=status.HTTP_201_CREATED)
def add_ruta_categoria(payload: RutaCategoriaCreate):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)
        cur.execute(
            """
            INSERT INTO Ruta_Categoria (cod_estado, cod_municipio, nombre_ruta, id_categoria)
            VALUES (%(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(id_categoria)s)
            RETURNING cod_estado, cod_municipio, nombre_ruta, id_categoria;
            """,
            payload.model_dump(),
        )
        return serialize_row(cur.fetchone())


@router.delete("/rutas/categorias")
def delete_ruta_categoria(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
    id_categoria: int = Query(..., ge=1),
):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            DELETE FROM Ruta_Categoria
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
              AND id_categoria = %(id_categoria)s
            RETURNING id_categoria;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "nombre_ruta": nombre_ruta,
                "id_categoria": id_categoria,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Ruta_Categoria no encontrada.")
    return {"deleted": True, "nombre_ruta": nombre_ruta, "id_categoria": id_categoria}


@router.post("/rutas/prefiere-modo", status_code=status.HTTP_201_CREATED)
def add_prefiere_modo(payload: PrefiereModoCreate):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)
        cur.execute(
            """
            INSERT INTO Prefiere_Modo (cod_estado, cod_municipio, nombre_ruta, cod_modo)
            VALUES (%(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(cod_modo)s)
            RETURNING cod_estado, cod_municipio, nombre_ruta, cod_modo;
            """,
            payload.model_dump(),
        )
        return serialize_row(cur.fetchone())


@router.delete("/rutas/prefiere-modo")
def delete_prefiere_modo(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    nombre_ruta: str = Query(...),
    cod_modo: str = Query(...),
):
    with get_db_cursor(commit=True) as cur:
        _assert_ruta_writable(cur, cod_estado, cod_municipio, nombre_ruta)
        cur.execute(
            """
            DELETE FROM Prefiere_Modo
            WHERE cod_estado = %(cod_estado)s
              AND cod_municipio = %(cod_municipio)s
              AND nombre_ruta = %(nombre_ruta)s
              AND cod_modo = %(cod_modo)s
            RETURNING cod_modo;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "nombre_ruta": nombre_ruta,
                "cod_modo": cod_modo,
            },
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail="Relación Prefiere_Modo no encontrada.")
    return {"deleted": True, "nombre_ruta": nombre_ruta, "cod_modo": cod_modo}


# ============================================================================
# 5. RF-CRUD-08: HISTORIALES DE RECORRIDO Y PASOS
# ============================================================================


@router.get("/historiales")
def list_historiales(
    page: int = Query(1, ge=1),
    page_size: int = Query(10, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "desc",
    id_usuario: int | None = None,
    cod_estado: str | None = None,
    cod_municipio: str | None = None,
    nombre_ruta: str | None = None,
    completado: bool | None = None,
    q: str | None = None,
):
    clauses = ["1 = 1"]
    params: dict = {}

    if id_usuario is not None:
        clauses.append("v.id_usuario = %(id_usuario)s")
        params["id_usuario"] = id_usuario
    if cod_estado:
        clauses.append("v.cod_estado = %(cod_estado)s")
        params["cod_estado"] = cod_estado
    if cod_municipio:
        clauses.append("v.cod_municipio = %(cod_municipio)s")
        params["cod_municipio"] = cod_municipio
    if nombre_ruta:
        clauses.append("v.nombre_ruta = %(nombre_ruta)s")
        params["nombre_ruta"] = nombre_ruta
    if completado is not None:
        clauses.append("v.completado = %(completado)s")
        params["completado"] = completado
    if q:
        clauses.append(
            "(v.nombre_ruta ILIKE %(q)s OR v.nombre_estado ILIKE %(q)s OR v.nombre_municipio ILIKE %(q)s)"
        )
        params["q"] = f"%{q.strip()}%"

    select_cols = (
        "v.id_recorrido, v.fecha_hora_inicio, v.fecha_hora_fin, v.duracion_real, "
        "v.completado, v.cod_estado, v.nombre_estado, v.cod_municipio, "
        "v.nombre_municipio, v.nombre_ruta, v.tipo_ruta, v.duracion_estimada, "
        "v.id_usuario, v.total_pasos_registrados"
    )
    allowed_sort = {
        "id_recorrido": "v.id_recorrido",
        "fecha_hora_inicio": "v.fecha_hora_inicio",
        "duracion_real": "v.duracion_real",
        "nombre_ruta": "v.nombre_ruta",
        "completado": "v.completado",
    }

    with get_db_cursor() as cur:
        return paginate_query(
            cur=cur,
            base_from_where=f"VW_M2_HISTORIAL_RECORRIDO_DETALLE v WHERE {' AND '.join(clauses)}",
            select_cols=select_cols,
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort=allowed_sort,
            default_sort="fecha_hora_inicio",
            page=page,
            page_size=page_size,
        )


@router.get("/historiales/{id_recorrido}")
def get_historial(id_recorrido: int):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                id_recorrido, fecha_hora_inicio, fecha_hora_fin, duracion_real,
                completado, cod_estado, nombre_estado, cod_municipio,
                nombre_municipio, nombre_ruta, tipo_ruta, duracion_estimada,
                id_usuario, total_pasos_registrados
            FROM VW_M2_HISTORIAL_RECORRIDO_DETALLE
            WHERE id_recorrido = %(id_recorrido)s;
            """,
            {"id_recorrido": id_recorrido},
        )
        hist = cur.fetchone()
        if hist is None:
            raise HTTPException(status_code=404, detail=f"Historial {id_recorrido} no encontrado.")

        cur.execute(
            """
            SELECT
                hp.id_recorrido,
                hp.nro_paso,
                hp.fecha_hora_llegada,
                hp.id_punto_itin,
                CASE
                    WHEN h.id_punto_itin IS NOT NULL THEN 'Hito Turistico'
                    WHEN pt.id_punto_itin IS NOT NULL THEN 'Parada Transporte'
                    ELSE 'Sin clasificar'
                END AS tipo_punto,
                COALESCE(h.nombre_hito, pt.nombre_parada) AS nombre_punto
            FROM Historial_Paso hp
            LEFT JOIN Hito_Turistico h ON h.id_punto_itin = hp.id_punto_itin
            LEFT JOIN Parada_Transporte pt ON pt.id_punto_itin = hp.id_punto_itin
            WHERE hp.id_recorrido = %(id_recorrido)s
            ORDER BY hp.nro_paso ASC;
            """,
            {"id_recorrido": id_recorrido},
        )
        pasos = serialize_rows(cur.fetchall())

    res = serialize_row(hist)
    res["pasos"] = pasos
    return res


@router.post("/historiales", status_code=status.HTTP_201_CREATED)
def create_historial(payload: HistorialCreate):
    data = payload.model_dump()
    auth = get_auth_context()
    if auth is not None and auth["perfil"] == "Visitante":
        data["id_usuario"] = auth["id_usuario"]
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            INSERT INTO Historial_Recorrido (
                fecha_hora_inicio, fecha_hora_fin, completado,
                cod_estado, cod_municipio, nombre_ruta, id_usuario
            ) VALUES (
                %(fecha_hora_inicio)s, %(fecha_hora_fin)s, %(completado)s,
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s, %(id_usuario)s
            )
            RETURNING id_recorrido;
            """,
            data,
        )
        new_id = int(cur.fetchone()["id_recorrido"])
    return get_historial(new_id)


@router.put("/historiales/{id_recorrido}")
def update_historial(id_recorrido: int, payload: HistorialUpdate):
    with get_db_cursor(commit=True) as cur:
        _assert_historial_writable(cur, id_recorrido)
        cur.execute(
            """
            UPDATE Historial_Recorrido
            SET fecha_hora_fin = %(fecha_hora_fin)s,
                completado = %(completado)s
            WHERE id_recorrido = %(id_recorrido)s
            RETURNING id_recorrido;
            """,
            {"id_recorrido": id_recorrido, "fecha_hora_fin": payload.fecha_hora_fin, "completado": payload.completado},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Historial {id_recorrido} no encontrado.")
    return get_historial(id_recorrido)


@router.delete("/historiales/{id_recorrido}")
def delete_historial(id_recorrido: int):
    with get_db_cursor(commit=True) as cur:
        _assert_historial_writable(cur, id_recorrido)
        cur.execute(
            "DELETE FROM Historial_Recorrido WHERE id_recorrido = %(id_recorrido)s RETURNING id_recorrido;",
            {"id_recorrido": id_recorrido},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Historial {id_recorrido} no encontrado.")
    return {"deleted": True, "id_recorrido": id_recorrido}


@router.post("/historiales/{id_recorrido}/pasos", status_code=status.HTTP_201_CREATED)
def add_historial_paso(id_recorrido: int, payload: HistorialPasoCreate):
    with get_db_cursor(commit=True) as cur:
        _assert_historial_writable(cur, id_recorrido)
        cur.execute(
            """
            INSERT INTO Historial_Paso (id_recorrido, nro_paso, fecha_hora_llegada, id_punto_itin)
            VALUES (%(id_recorrido)s, %(nro_paso)s, %(fecha_hora_llegada)s, %(id_punto_itin)s)
            RETURNING id_recorrido, nro_paso, fecha_hora_llegada, id_punto_itin;
            """,
            payload.model_dump() | {"id_recorrido": id_recorrido},
        )
        return serialize_row(cur.fetchone())


@router.delete("/historiales/{id_recorrido}/pasos/{nro_paso}")
def delete_historial_paso(id_recorrido: int, nro_paso: int):
    with get_db_cursor(commit=True) as cur:
        _assert_historial_writable(cur, id_recorrido)
        cur.execute(
            """
            DELETE FROM Historial_Paso
            WHERE id_recorrido = %(id_recorrido)s AND nro_paso = %(nro_paso)s
            RETURNING nro_paso;
            """,
            {"id_recorrido": id_recorrido, "nro_paso": nro_paso},
        )
        if cur.fetchone() is None:
            raise HTTPException(status_code=404, detail=f"Paso {nro_paso} del historial {id_recorrido} no encontrado.")
    return {"deleted": True, "id_recorrido": id_recorrido, "nro_paso": nro_paso}


# ============================================================================
# 6. CONSULTAS COMPLEJAS DEL NEGOCIO (TRANSBORDO 5 KM Y MOVILIDAD ACCESIBLE)
# ============================================================================


@router.get("/consultas/transbordo-5km")
def consulta_transbordo_5km(
    cod_estado: str = Query(...),
    cod_municipio: str = Query(...),
    cod_parroquia: str = Query(...),
    nombre_hito: str = Query(...),
    radio_max_m: float = Query(5000.0, gt=0, le=50000.0),
):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_terminal, nombre_parada, cod_modo, modalidad, tarifa_basica,
                nivel_accesibilidad, frecuencia_min, aforo_max,
                estado_disponibilidad, iluminacion_nocturna, estado_via_adyacente,
                distancia_3d_m, distancia_km
            FROM FN_PARADAS_TRANSBORDO_5KM(
                %(cod_estado)s, %(cod_municipio)s, %(cod_parroquia)s,
                %(nombre_hito)s, %(radio_max_m)s
            )
            ORDER BY distancia_3d_m ASC;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "cod_parroquia": cod_parroquia,
                "nombre_hito": nombre_hito,
                "radio_max_m": radio_max_m,
            },
        )
        items = serialize_rows(cur.fetchall())

    return {
        "hito": {
            "cod_estado": cod_estado,
            "cod_municipio": cod_municipio,
            "cod_parroquia": cod_parroquia,
            "nombre_hito": nombre_hito,
        },
        "radio_max_m": radio_max_m,
        "total": len(items),
        "items": items,
    }


@router.get("/consultas/movilidad-accesible")
def consulta_movilidad_accesible(
    cod_estado: str | None = None,
    cod_municipio: str | None = None,
    pendiente_max_pct: float = Query(8.0, gt=0, le=50.0),
    nivel_min_accesibilidad: int = Query(4, ge=0, le=5),
):
    with get_db_cursor() as cur:
        cur.execute(
            """
            SELECT
                cod_estado, nombre_estado, cod_municipio, nombre_municipio,
                nombre_ruta, experto_curador, duracion_estimada,
                mejor_horario_inicio, nivel_dificultad, ambito,
                total_pasos, total_tramos, pendiente_maxima_ruta_pct,
                nivel_min_paradas
            FROM FN_RUTA_ACCESIBLE_UNIVERSAL(
                %(cod_estado)s, %(cod_municipio)s,
                %(pendiente_max_pct)s, %(nivel_min_accesibilidad)s::SMALLINT
            )
            ORDER BY nombre_estado, nombre_municipio, nombre_ruta;
            """,
            {
                "cod_estado": cod_estado,
                "cod_municipio": cod_municipio,
                "pendiente_max_pct": pendiente_max_pct,
                "nivel_min_accesibilidad": nivel_min_accesibilidad,
            },
        )
        items = serialize_rows(cur.fetchall())

    return {
        "filtros": {
            "cod_estado": cod_estado,
            "cod_municipio": cod_municipio,
            "pendiente_max_pct": pendiente_max_pct,
            "nivel_min_accesibilidad": nivel_min_accesibilidad,
        },
        "total": len(items),
        "items": items,
    }


# ============================================================================
# 7. VALOR AGREGADO RF-VA-02: MOTOR DE RECOMENDACIÓN Y RUTEO INCLUSIVO
# ============================================================================


@router.post("/ruteo-inclusivo/generar", status_code=status.HTTP_201_CREATED)
def generar_ruta_inclusiva(payload: RuteoInclusivoRequest):
    data = payload.model_dump()
    auth = get_auth_context()
    if auth is not None and auth["perfil"] == "Visitante":
        data["id_usuario"] = auth["id_usuario"]
    with get_db_cursor(commit=True) as cur:
        cur.execute(
            """
            CALL SP_GENERAR_RUTA_ACCESIBLE(
                %(cod_estado)s, %(cod_municipio)s, %(nombre_ruta)s,
                %(id_usuario)s, %(ventana_min)s, %(nivel_min_accesibilidad)s::SMALLINT,
                %(pendiente_max_pct)s, %(hora_inicio)s,
                %(modos_preferidos)s::VARCHAR[], %(max_hitos)s, NULL, NULL
            );
            """,
            data,
        )
        out = cur.fetchone()

    detalle = get_ruta_detalle(payload.cod_estado, payload.cod_municipio, payload.nombre_ruta)
    return {
        "generada": True,
        "total_pasos": int(out["p_total_pasos"]),
        "duracion_calculada_min": int(out["p_duracion_calculada_min"]),
        "ruta": detalle,
    }


# ============================================================================
# 8. REPORTE ESTRATÉGICO M2: MATRIZ DE CONECTIVIDAD Y AFORO DE TRANSBORDOS
# ============================================================================


@router.get("/reportes/conectividad-aforo")
def get_reporte_conectividad_aforo(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    sort_by: str | None = None,
    sort_dir: str = "desc",
    cod_modo: str | None = None,
    nivel_min_accesibilidad: int | None = Query(default=None, ge=0, le=5),
    estado_disponibilidad: str | None = None,
    estado_via_adyacente: str | None = None,
    iluminacion_nocturna: bool | None = None,
    q: str | None = None,
):
    from_where, params = _reporte_transbordos_filter_parts(
        cod_modo,
        nivel_min_accesibilidad,
        estado_disponibilidad,
        estado_via_adyacente,
        iluminacion_nocturna,
        q,
    )
    select_cols = (
        "v.cod_terminal, v.nombre_parada, v.cod_modo, v.modalidad, "
        "v.tarifa_basica, v.nivel_accesibilidad, v.nivel_accesibilidad_texto, "
        "v.hora_apertura, v.hora_cierre, v.estado_disponibilidad, "
        "v.frecuencia_min, v.aforo_max, v.capacidad_horaria_pax, "
        "v.techo, v.iluminacion_nocturna, v.taquilla, v.vigilancia, "
        "v.estac_transferencia, v.resguardo_bicicletas, v.estado_via_adyacente, "
        "v.tiene_via_cerrada, v.total_vias_adyacentes, v.total_rutas_servidas, "
        "v.total_hitos_cercanos, v.estado_operativo_efectivo"
    )
    allowed_sort = {
        "cod_terminal": "v.cod_terminal",
        "nombre_parada": "v.nombre_parada",
        "modalidad": "v.modalidad",
        "frecuencia_min": "v.frecuencia_min",
        "aforo_max": "v.aforo_max",
        "capacidad_horaria_pax": "v.capacidad_horaria_pax",
        "nivel_accesibilidad": "v.nivel_accesibilidad",
        "estado_disponibilidad": "v.estado_disponibilidad",
    }

    with get_db_cursor() as cur:
        page_data = paginate_query(
            cur=cur,
            base_from_where=from_where,
            select_cols=select_cols,
            params=params,
            sort_by=sort_by,
            sort_dir=sort_dir,
            allowed_sort=allowed_sort,
            default_sort="aforo_max",
            page=page,
            page_size=page_size,
        )
        cur.execute(
            f"""
            SELECT
                COUNT(*) AS total_paradas,
                COALESCE(SUM(CASE WHEN v.estado_operativo_efectivo = 'Operativa' THEN 1 ELSE 0 END), 0) AS paradas_operativas,
                COALESCE(SUM(CASE WHEN v.estado_operativo_efectivo <> 'Operativa' THEN 1 ELSE 0 END), 0) AS paradas_con_restriccion,
                COALESCE(SUM(v.aforo_max), 0) AS aforo_total_pax,
                COALESCE(ROUND(SUM(v.capacidad_horaria_pax), 2), 0.00) AS capacidad_horaria_total_pax,
                COALESCE(ROUND(AVG(v.frecuencia_min), 2), 0.00) AS frecuencia_promedio_min
            FROM {from_where};
            """,
            params,
        )
        kpis = serialize_row(cur.fetchone())

    return page_data | {"kpis": kpis}


@router.get("/reportes/conectividad-aforo/csv")
def export_reporte_conectividad_aforo_csv(
    cod_modo: str | None = None,
    nivel_min_accesibilidad: int | None = Query(default=None, ge=0, le=5),
    estado_disponibilidad: str | None = None,
    estado_via_adyacente: str | None = None,
    iluminacion_nocturna: bool | None = None,
    q: str | None = None,
):
    from_where, params = _reporte_transbordos_filter_parts(
        cod_modo,
        nivel_min_accesibilidad,
        estado_disponibilidad,
        estado_via_adyacente,
        iluminacion_nocturna,
        q,
    )
    with get_db_cursor() as cur:
        cur.execute(
            f"""
            SELECT
                v.cod_terminal,
                v.nombre_parada,
                v.modalidad,
                v.nivel_accesibilidad,
                v.nivel_accesibilidad_texto,
                v.frecuencia_min,
                v.aforo_max,
                v.capacidad_horaria_pax,
                v.estado_disponibilidad,
                v.estado_via_adyacente,
                v.estado_operativo_efectivo,
                v.total_rutas_servidas,
                v.total_hitos_cercanos
            FROM {from_where}
            ORDER BY v.aforo_max DESC, v.cod_terminal ASC;
            """,
            params,
        )
        rows = cur.fetchall()

    buffer = io.StringIO()
    buffer.write("\ufeff")
    writer = csv.writer(buffer)
    writer.writerow(
        [
            "Codigo_Terminal",
            "Nombre_Parada",
            "Modalidad",
            "Nivel_Accesibilidad",
            "Categoria_Accesibilidad",
            "Frecuencia_Min",
            "Aforo_Max",
            "Capacidad_Horaria_Pax",
            "Estado_Disponibilidad",
            "Estado_Via_Adyacente",
            "Estado_Operativo_Efectivo",
            "Rutas_Servidas",
            "Hitos_Cercanos",
        ]
    )
    for r in rows:
        writer.writerow(
            [
                r["cod_terminal"],
                r["nombre_parada"],
                r["modalidad"],
                r["nivel_accesibilidad"],
                r["nivel_accesibilidad_texto"],
                r["frecuencia_min"],
                r["aforo_max"],
                r["capacidad_horaria_pax"],
                r["estado_disponibilidad"],
                r["estado_via_adyacente"],
                r["estado_operativo_efectivo"],
                r["total_rutas_servidas"],
                r["total_hitos_cercanos"],
            ]
        )

    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="conectividad_aforo_transbordos_m2.csv"'},
    )
