-- ============================================================================
-- Archivo: 03_m2_privilegios.sql
-- Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
-- Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
-- Descripción: Seguridad lógica (DCL) idempotente para el Módulo 2: revocación
--              del acceso público implícito (principio de mínimo privilegio) y
--              asignación granular por rol sobre las 18 tablas, 7 vistas y
--              secuencias del Módulo 2.
-- ============================================================================

-- 1. Verificación idempotente de roles base del proyecto y cuenta de reportes
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_admin_rutas') THEN
        CREATE ROLE rol_admin_rutas NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_visitante') THEN
        CREATE ROLE rol_visitante NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_guia') THEN
        CREATE ROLE rol_guia NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_comercio') THEN
        CREATE ROLE rol_comercio NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_ente_publico') THEN
        CREATE ROLE rol_ente_publico NOLOGIN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rol_reportes') THEN
        CREATE ROLE rol_reportes NOLOGIN;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'usr_reportes') THEN
        CREATE USER usr_reportes WITH PASSWORD 'rutas_reportes_2026';
    END IF;

    EXECUTE format(
        'GRANT CONNECT ON DATABASE %I TO rol_admin_rutas, rol_visitante, rol_guia, rol_comercio, rol_ente_publico, rol_reportes',
        current_database()
    );
END
$$;

GRANT rol_reportes TO usr_reportes;
GRANT USAGE ON SCHEMA public TO rol_admin_rutas, rol_visitante, rol_guia, rol_comercio, rol_ente_publico, rol_reportes;

-- 2. Principio de mínimo privilegio: revocar acceso público implícito en objetos M2
REVOKE ALL ON TABLE
    Tramo_Via,
    Condicion_Terreno,
    Tramo_Condicion,
    Modo_Transporte,
    Tramo_Modo,
    Parada_Transporte,
    Adyacente_A,
    Cerca_De,
    Ruta,
    Ruta_Fija,
    Ruta_Dinamica,
    Prefiere_Modo,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo,
    Historial_Recorrido,
    Historial_Paso
FROM PUBLIC;

REVOKE ALL ON TABLE
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
FROM PUBLIC;

-- 3. Privilegios para rol dedicado a reportes estratégicos (Jaspersoft / BI)
--    Solo lectura sobre vistas estratégicas de M2 y catálogo de modos (sin acceso a tablas operativas base)
GRANT SELECT ON TABLE
    Modo_Transporte,
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
TO rol_reportes;

-- 4. Privilegios de solo lectura para Guía Turístico y Comercio Aliado
GRANT SELECT ON TABLE
    Tramo_Via,
    Condicion_Terreno,
    Tramo_Condicion,
    Modo_Transporte,
    Tramo_Modo,
    Parada_Transporte,
    Adyacente_A,
    Cerca_De,
    Ruta,
    Ruta_Fija,
    Ruta_Dinamica,
    Prefiere_Modo,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo,
    Historial_Recorrido,
    Historial_Paso,
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
TO rol_guia, rol_comercio;

-- 5. Privilegios para Visitante:
--    Lectura sobre toda la red/rutas + gestión de sus propias rutas dinámicas e historiales
--    (sin permisos de escritura sobre infraestructura vial, paradas ni rutas fijas curadas)
GRANT SELECT ON TABLE
    Tramo_Via,
    Condicion_Terreno,
    Tramo_Condicion,
    Modo_Transporte,
    Tramo_Modo,
    Parada_Transporte,
    Adyacente_A,
    Cerca_De,
    Ruta,
    Ruta_Fija,
    Ruta_Dinamica,
    Prefiere_Modo,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo,
    Historial_Recorrido,
    Historial_Paso,
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
TO rol_visitante;

GRANT INSERT, UPDATE, DELETE ON TABLE
    Ruta,
    Ruta_Dinamica,
    Prefiere_Modo,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo,
    Historial_Recorrido,
    Historial_Paso
TO rol_visitante;

GRANT SELECT, INSERT, DELETE ON TABLE
    Objeto_Evaluable
TO rol_visitante;

GRANT USAGE, SELECT ON SEQUENCE
    objeto_evaluable_id_obj_evaluable_seq,
    historial_recorrido_id_recorrido_seq
TO rol_visitante;

-- 6. Privilegios para Ente Público:
--    Gestión operativa de la red vial, paradas y rutas fijas (sin modificar historiales ni rutas dinámicas de visitantes)
GRANT SELECT ON TABLE
    Ruta_Dinamica,
    Prefiere_Modo,
    Historial_Recorrido,
    Historial_Paso,
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
TO rol_ente_publico;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    Tramo_Via,
    Condicion_Terreno,
    Tramo_Condicion,
    Modo_Transporte,
    Tramo_Modo,
    Parada_Transporte,
    Adyacente_A,
    Cerca_De,
    Ruta,
    Ruta_Fija,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo
TO rol_ente_publico;

GRANT SELECT, INSERT, DELETE ON TABLE
    Punto_Itinerario,
    Elemento_Afectable,
    Objeto_Evaluable
TO rol_ente_publico;

GRANT USAGE, SELECT ON SEQUENCE
    punto_itinerario_id_punto_itin_seq,
    elemento_afectable_id_elem_afectable_seq,
    objeto_evaluable_id_obj_evaluable_seq
TO rol_ente_publico;

-- 7. Privilegios totales para Administrador del Sistema
GRANT ALL PRIVILEGES ON TABLE
    Tramo_Via,
    Condicion_Terreno,
    Tramo_Condicion,
    Modo_Transporte,
    Tramo_Modo,
    Parada_Transporte,
    Adyacente_A,
    Cerca_De,
    Ruta,
    Ruta_Fija,
    Ruta_Dinamica,
    Prefiere_Modo,
    Ruta_Categoria,
    Sirve_A,
    Itinerario_Paso,
    Recorre_Tramo,
    Historial_Recorrido,
    Historial_Paso,
    VW_M2_TRAMOS_VIA_DETALLE,
    VW_M2_PARADAS_DETALLE,
    VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS,
    VW_M2_RUTAS_CATALOGO,
    VW_M2_ITINERARIO_PASOS_DETALLE,
    VW_M2_HISTORIAL_RECORRIDO_DETALLE,
    VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE
TO rol_admin_rutas;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO rol_admin_rutas;
