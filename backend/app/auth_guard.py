"""
============================================================================
Archivo: backend/app/auth_guard.py
Módulo: Base común (Integración de Autenticación y RBAC M1/M2/M3)
Autor responsable: José Alejandro Montes de Oca Tineo - C.I. 31.066.053
Descripción: Valida sesión Bearer de M3, aplica la matriz RBAC por perfil web
             y activa el rol real de PostgreSQL (SET LOCAL ROLE + rutas.id_usuario)
             en cada transacción de M1 y M2.
============================================================================
"""
from __future__ import annotations

from typing import AsyncIterator

from fastapi import HTTPException, Request

from app.db import reset_auth_context, set_auth_context
from app.m3_deps import ROLES, Profile


def _check_access(perfil: str, method: str, path: str) -> None:
    if perfil == "Admin":
        return

    if method == "GET":
        if path.startswith("/api/m1/reportes") or path.startswith("/api/m2/reportes"):
            if perfil != "Ente":
                raise HTTPException(
                    status_code=403,
                    detail="Los reportes estratégicos están reservados a perfiles Ente público o Administración.",
                )
        return

    # Operaciones de escritura (POST, PUT, DELETE)
    if path.startswith("/api/m1/"):
        if (
            path.startswith("/api/m1/estados")
            or path.startswith("/api/m1/municipios")
            or path.startswith("/api/m1/parroquias")
            or path.startswith("/api/m1/categorias")
        ):
            raise HTTPException(
                status_code=403,
                detail="Solo Administración puede modificar la división territorial o las categorías maestras.",
            )
        if perfil != "Ente":
            raise HTTPException(
                status_code=403,
                detail="Tu perfil no tiene permisos de edición sobre patrimonio, horarios, eventos o RA.",
            )
        return

    if path.startswith("/api/m2/"):
        if (
            path.startswith("/api/m2/tramos")
            or path.startswith("/api/m2/paradas")
            or path.startswith("/api/m2/catalogos")
        ):
            if perfil != "Ente":
                raise HTTPException(
                    status_code=403,
                    detail="Solo Ente público o Administración pueden gestionar infraestructura vial y paradas.",
                )
            return
        if path.startswith("/api/m2/historiales"):
            if perfil != "Visitante":
                raise HTTPException(
                    status_code=403,
                    detail="Solo Visitante o Administración pueden registrar historiales de recorrido.",
                )
            return
        if path.startswith("/api/m2/ruteo-inclusivo"):
            if perfil != "Visitante":
                raise HTTPException(
                    status_code=403,
                    detail="Solo Visitante o Administración pueden generar rutas dinámicas personalizadas.",
                )
            return
        if path.startswith("/api/m2/rutas"):
            if perfil not in ("Ente", "Visitante"):
                raise HTTPException(
                    status_code=403,
                    detail="Tu perfil no puede crear o modificar rutas ni itinerarios.",
                )
            return


async def enforce_rbac(request: Request, profile: Profile) -> AsyncIterator[dict]:
    """Dependencia FastAPI que valida permisos RBAC y propaga el rol DB a db.py."""
    perfil = profile["perfil"]
    _check_access(perfil, request.method.upper(), request.url.path)

    token = set_auth_context(
        {
            "pg_role": ROLES[perfil],
            "id_usuario": profile["id_usuario"],
            "perfil": perfil,
        }
    )
    try:
        yield profile
    finally:
        reset_auth_context(token)
