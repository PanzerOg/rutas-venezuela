-- ============================================================================
-- Archivo: 07_m2_vistas_indices.sql
-- Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
-- Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
-- Descripción: Vistas con cálculo dinámico de los 4 atributos derivados
--              excluidos físicamente (desnivel_m, pendiente_pct,
--              tiempo_acumulado_min, duracion_real), vistas de consulta de
--              movilidad/reporte estratégico M2 e índices B+-tree.
--              Regla estricta de cátedra: CERO subconsultas en SELECT y CERO
--              tablas derivadas en FROM/JOIN. Sin llamadas a rutinas de
--              03_logic/ para respetar el orden de arranque de 00_init.sh.
-- ============================================================================

-- 1. Vista detallada de Tramos Viales con atributos derivados desnivel_m y pendiente_pct
CREATE OR REPLACE VIEW VW_M2_TRAMOS_VIA_DETALLE AS
SELECT
    tv.cod_via,
    tv.nombre_via,
    tv.tipo_via,
    tv.longitud_m,
    tv.estado_via,
    tv.accesible_mov_reducida,
    tv.lat_ini,
    tv.lon_ini,
    tv.elev_ini,
    tv.lat_fin,
    tv.lon_fin,
    tv.elev_fin,
    (tv.elev_fin - tv.elev_ini)::NUMERIC(8,2) AS desnivel_m,
    ROUND((ABS(tv.elev_fin - tv.elev_ini) / tv.longitud_m) * 100.0, 2) AS pendiente_pct,
    tv.id_elem_afectable,
    COALESCE(
        STRING_AGG(DISTINCT ct.descripcion, ', ' ORDER BY ct.descripcion),
        'Sin condicion registrada'
    ) AS condiciones_terreno,
    COALESCE(
        STRING_AGG(DISTINCT mt.nombre_modo, ', ' ORDER BY mt.nombre_modo),
        'Sin modo registrado'
    ) AS modos_admitidos
FROM Tramo_Via tv
LEFT JOIN Tramo_Condicion tc
    ON tc.cod_via = tv.cod_via
LEFT JOIN Condicion_Terreno ct
    ON ct.cod_condicion = tc.cod_condicion
LEFT JOIN Tramo_Modo tm
    ON tm.cod_via = tv.cod_via
LEFT JOIN Modo_Transporte mt
    ON mt.cod_modo = tm.cod_modo
GROUP BY
    tv.cod_via,
    tv.nombre_via,
    tv.tipo_via,
    tv.longitud_m,
    tv.estado_via,
    tv.accesible_mov_reducida,
    tv.lat_ini,
    tv.lon_ini,
    tv.elev_ini,
    tv.lat_fin,
    tv.lon_fin,
    tv.elev_fin,
    tv.id_elem_afectable;

-- 2. Vista consolidada de Paradas de Transporte con modalidad (Modo_Transporte)
--    y estado operativo de sus vías adyacentes
CREATE OR REPLACE VIEW VW_M2_PARADAS_DETALLE AS
SELECT
    pt.cod_terminal,
    pt.nombre_parada,
    pt.cod_modo,
    mt.nombre_modo AS modalidad,
    pt.tarifa_basica,
    pt.nivel_accesibilidad,
    pt.hora_apertura,
    pt.hora_cierre,
    pt.estado_disponibilidad,
    pt.frecuencia_min,
    pt.aforo_max,
    pt.latitud,
    pt.longitud,
    pt.elevacion,
    pt.techo,
    pt.iluminacion_nocturna,
    pt.taquilla,
    pt.vigilancia,
    pt.estac_transferencia,
    pt.resguardo_bicicletas,
    pt.id_punto_itin,
    COUNT(DISTINCT ady.cod_via) AS total_vias_adyacentes,
    COALESCE(BOOL_OR(tv.estado_via = 'Cierre total'), FALSE) AS tiene_via_cerrada,
    CASE
        WHEN COUNT(DISTINCT ady.cod_via) = 0 THEN 'Sin via asociada'
        WHEN BOOL_OR(tv.estado_via = 'Cierre total') THEN 'Cierre total'
        WHEN BOOL_OR(tv.estado_via = 'Restringida') THEN 'Restringida'
        ELSE 'Operativa'
    END AS estado_via_adyacente,
    COUNT(DISTINCT sa.cod_estado || '|' || sa.cod_municipio || '|' || sa.nombre_ruta) AS total_rutas_servidas,
    COUNT(DISTINCT cd.cod_estado || '|' || cd.cod_municipio || '|' || cd.cod_parroquia || '|' || cd.nombre_hito) AS total_hitos_cercanos
FROM Parada_Transporte pt
JOIN Modo_Transporte mt
    ON mt.cod_modo = pt.cod_modo
LEFT JOIN Adyacente_A ady
    ON ady.cod_terminal = pt.cod_terminal
LEFT JOIN Tramo_Via tv
    ON tv.cod_via = ady.cod_via
LEFT JOIN Sirve_A sa
    ON sa.cod_terminal = pt.cod_terminal
LEFT JOIN Cerca_De cd
    ON cd.cod_terminal = pt.cod_terminal
GROUP BY
    pt.cod_terminal,
    pt.nombre_parada,
    pt.cod_modo,
    mt.nombre_modo,
    pt.tarifa_basica,
    pt.nivel_accesibilidad,
    pt.hora_apertura,
    pt.hora_cierre,
    pt.estado_disponibilidad,
    pt.frecuencia_min,
    pt.aforo_max,
    pt.latitud,
    pt.longitud,
    pt.elevacion,
    pt.techo,
    pt.iluminacion_nocturna,
    pt.taquilla,
    pt.vigilancia,
    pt.estac_transferencia,
    pt.resguardo_bicicletas,
    pt.id_punto_itin;

-- 3. Vista Estratégica M2 para Reporte Jaspersoft:
--    Matriz de Conectividad y Aforo de Transbordos
CREATE OR REPLACE VIEW VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS AS
SELECT
    p.cod_terminal,
    p.nombre_parada,
    p.cod_modo,
    p.modalidad,
    p.tarifa_basica,
    p.nivel_accesibilidad,
    CASE
        WHEN p.nivel_accesibilidad >= 4 THEN 'Alta (Universal)'
        WHEN p.nivel_accesibilidad >= 2 THEN 'Media'
        ELSE 'Basica'
    END AS nivel_accesibilidad_texto,
    p.hora_apertura,
    p.hora_cierre,
    p.estado_disponibilidad,
    p.frecuencia_min,
    p.aforo_max,
    ROUND((p.aforo_max::NUMERIC * 60.0) / p.frecuencia_min::NUMERIC, 2) AS capacidad_horaria_pax,
    p.techo,
    p.iluminacion_nocturna,
    p.taquilla,
    p.vigilancia,
    p.estac_transferencia,
    p.resguardo_bicicletas,
    p.estado_via_adyacente,
    p.tiene_via_cerrada,
    p.total_vias_adyacentes,
    p.total_rutas_servidas,
    p.total_hitos_cercanos,
    CASE
        WHEN p.estado_disponibilidad = 'Activa' AND NOT p.tiene_via_cerrada THEN 'Operativa'
        ELSE 'Con Restriccion'
    END AS estado_operativo_efectivo,
    p.latitud,
    p.longitud,
    p.elevacion
FROM VW_M2_PARADAS_DETALLE p;

-- 4. Vista consolidada del Catálogo de Rutas (Fijas y Dinámicas)
CREATE OR REPLACE VIEW VW_M2_RUTAS_CATALOGO AS
SELECT
    r.cod_estado,
    e.nombre_estado,
    r.cod_municipio,
    m.nombre_municipio,
    e.nombre_estado || ' > ' || m.nombre_municipio AS origen_territorial,
    r.nombre_ruta,
    r.duracion_estimada,
    r.mejor_horario_inicio,
    r.nivel_dificultad,
    r.ambito,
    r.tipo_ruta,
    r.id_obj_evaluable,
    rf.experto_curador,
    rd.id_usuario AS id_usuario_creador,
    COALESCE(
        STRING_AGG(DISTINCT c.nombre_categoria, ', ' ORDER BY c.nombre_categoria),
        'Sin categoria'
    ) AS categorias_lista,
    COUNT(DISTINCT ip.nro_paso) AS total_pasos,
    COUNT(DISTINCT sa.cod_terminal) AS total_paradas_servidas
FROM Ruta r
JOIN Municipio m
    ON m.cod_estado = r.cod_estado
   AND m.cod_municipio = r.cod_municipio
JOIN Estado e
    ON e.cod_estado = m.cod_estado
LEFT JOIN Ruta_Fija rf
    ON rf.cod_estado = r.cod_estado
   AND rf.cod_municipio = r.cod_municipio
   AND rf.nombre_ruta = r.nombre_ruta
LEFT JOIN Ruta_Dinamica rd
    ON rd.cod_estado = r.cod_estado
   AND rd.cod_municipio = r.cod_municipio
   AND rd.nombre_ruta = r.nombre_ruta
LEFT JOIN Ruta_Categoria rc
    ON rc.cod_estado = r.cod_estado
   AND rc.cod_municipio = r.cod_municipio
   AND rc.nombre_ruta = r.nombre_ruta
LEFT JOIN Categoria c
    ON c.id_categoria = rc.id_categoria
LEFT JOIN Itinerario_Paso ip
    ON ip.cod_estado = r.cod_estado
   AND ip.cod_municipio = r.cod_municipio
   AND ip.nombre_ruta = r.nombre_ruta
LEFT JOIN Sirve_A sa
    ON sa.cod_estado = r.cod_estado
   AND sa.cod_municipio = r.cod_municipio
   AND sa.nombre_ruta = r.nombre_ruta
GROUP BY
    r.cod_estado,
    e.nombre_estado,
    r.cod_municipio,
    m.nombre_municipio,
    r.nombre_ruta,
    r.duracion_estimada,
    r.mejor_horario_inicio,
    r.nivel_dificultad,
    r.ambito,
    r.tipo_ruta,
    r.id_obj_evaluable,
    rf.experto_curador,
    rd.id_usuario;

-- 5. Vista de Pasos de Itinerario con atributo derivado tiempo_acumulado_min
--    (calculado vía función de ventana SUM(...) OVER (...))
CREATE OR REPLACE VIEW VW_M2_ITINERARIO_PASOS_DETALLE AS
SELECT
    ip.cod_estado,
    ip.cod_municipio,
    ip.nombre_ruta,
    r.tipo_ruta,
    ip.nro_paso,
    ip.tiempo_desde_anterior_min,
    SUM(ip.tiempo_desde_anterior_min) OVER (
        PARTITION BY ip.cod_estado, ip.cod_municipio, ip.nombre_ruta
        ORDER BY ip.nro_paso
        ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
    )::INTEGER AS tiempo_acumulado_min,
    ip.id_punto_itin,
    CASE
        WHEN h.id_punto_itin IS NOT NULL THEN 'Hito Turistico'
        WHEN pt.id_punto_itin IS NOT NULL THEN 'Parada Transporte'
        ELSE 'Sin clasificar'
    END AS tipo_punto,
    COALESCE(h.nombre_hito, pt.nombre_parada) AS nombre_punto,
    pt.cod_terminal,
    mt.nombre_modo AS modalidad_parada,
    COALESCE(h.latitud, pt.latitud) AS latitud,
    COALESCE(h.longitud, pt.longitud) AS longitud,
    COALESCE(h.elevacion, pt.elevacion) AS elevacion
FROM Itinerario_Paso ip
JOIN Ruta r
    ON r.cod_estado = ip.cod_estado
   AND r.cod_municipio = ip.cod_municipio
   AND r.nombre_ruta = ip.nombre_ruta
LEFT JOIN Hito_Turistico h
    ON h.id_punto_itin = ip.id_punto_itin
LEFT JOIN Parada_Transporte pt
    ON pt.id_punto_itin = ip.id_punto_itin
LEFT JOIN Modo_Transporte mt
    ON mt.cod_modo = pt.cod_modo;

-- 6. Vista de Historiales de Recorrido con atributo derivado duracion_real (en minutos)
CREATE OR REPLACE VIEW VW_M2_HISTORIAL_RECORRIDO_DETALLE AS
SELECT
    hr.id_recorrido,
    hr.fecha_hora_inicio,
    hr.fecha_hora_fin,
    CASE
        WHEN hr.fecha_hora_fin IS NOT NULL THEN
            ROUND((EXTRACT(EPOCH FROM (hr.fecha_hora_fin - hr.fecha_hora_inicio)) / 60.0)::NUMERIC, 2)
        ELSE NULL
    END AS duracion_real,
    hr.completado,
    hr.cod_estado,
    e.nombre_estado,
    hr.cod_municipio,
    m.nombre_municipio,
    hr.nombre_ruta,
    r.tipo_ruta,
    r.duracion_estimada,
    hr.id_usuario,
    COUNT(hp.nro_paso) AS total_pasos_registrados
FROM Historial_Recorrido hr
JOIN Ruta r
    ON r.cod_estado = hr.cod_estado
   AND r.cod_municipio = hr.cod_municipio
   AND r.nombre_ruta = hr.nombre_ruta
JOIN Municipio m
    ON m.cod_estado = r.cod_estado
   AND m.cod_municipio = r.cod_municipio
JOIN Estado e
    ON e.cod_estado = m.cod_estado
LEFT JOIN Historial_Paso hp
    ON hp.id_recorrido = hr.id_recorrido
GROUP BY
    hr.id_recorrido,
    hr.fecha_hora_inicio,
    hr.fecha_hora_fin,
    hr.completado,
    hr.cod_estado,
    e.nombre_estado,
    hr.cod_municipio,
    m.nombre_municipio,
    hr.nombre_ruta,
    r.tipo_ruta,
    r.duracion_estimada,
    hr.id_usuario;

-- 7. Vista de Consulta de Movilidad (M2):
--    Rutas turísticas fijas con accesibilidad universal continua:
--    - Todos sus tramos viales están operativos, accesibles para movilidad reducida,
--      con condición de terreno pavimentada y sin pendiente pronunciada (<= 8.00%).
--    - Todas las paradas que integran su itinerario o le sirven (Sirve_A) están
--      activas y equipadas con accesibilidad universal (nivel_accesibilidad >= 4).
CREATE OR REPLACE VIEW VW_M2_CONSULTA_MOVILIDAD_ACCESIBLE AS
SELECT
    r.cod_estado,
    e.nombre_estado,
    r.cod_municipio,
    m.nombre_municipio,
    r.nombre_ruta,
    rf.experto_curador,
    r.duracion_estimada,
    r.mejor_horario_inicio,
    r.nivel_dificultad,
    r.ambito
FROM Ruta r
JOIN Ruta_Fija rf
    ON rf.cod_estado = r.cod_estado
   AND rf.cod_municipio = r.cod_municipio
   AND rf.nombre_ruta = r.nombre_ruta
JOIN Municipio m
    ON m.cod_estado = r.cod_estado
   AND m.cod_municipio = r.cod_municipio
JOIN Estado e
    ON e.cod_estado = m.cod_estado
WHERE r.tipo_ruta = 'Fija'
  AND EXISTS (
      SELECT 1
      FROM Itinerario_Paso ip
      WHERE ip.cod_estado = r.cod_estado
        AND ip.cod_municipio = r.cod_municipio
        AND ip.nombre_ruta = r.nombre_ruta
  )
  AND EXISTS (
      SELECT 1
      FROM Recorre_Tramo rt
      WHERE rt.cod_estado = r.cod_estado
        AND rt.cod_municipio = r.cod_municipio
        AND rt.nombre_ruta = r.nombre_ruta
  )
  AND NOT EXISTS (
      SELECT 1
      FROM Recorre_Tramo rt
      JOIN Tramo_Via tv
          ON tv.cod_via = rt.cod_via
      WHERE rt.cod_estado = r.cod_estado
        AND rt.cod_municipio = r.cod_municipio
        AND rt.nombre_ruta = r.nombre_ruta
        AND (
            tv.estado_via <> 'Operativa'
            OR tv.accesible_mov_reducida = FALSE
            OR ROUND((ABS(tv.elev_fin - tv.elev_ini) / tv.longitud_m) * 100.0, 2) > 8.00
            OR NOT EXISTS (
                SELECT 1
                FROM Tramo_Condicion tc
                JOIN Condicion_Terreno ct
                    ON ct.cod_condicion = tc.cod_condicion
                WHERE tc.cod_via = tv.cod_via
                  AND LOWER(ct.descripcion) LIKE '%paviment%'
            )
        )
  )
  AND NOT EXISTS (
      SELECT 1
      FROM Itinerario_Paso ip
      JOIN Parada_Transporte pt
          ON pt.id_punto_itin = ip.id_punto_itin
      WHERE ip.cod_estado = r.cod_estado
        AND ip.cod_municipio = r.cod_municipio
        AND ip.nombre_ruta = r.nombre_ruta
        AND (
            pt.estado_disponibilidad <> 'Activa'
            OR pt.nivel_accesibilidad < 4
        )
  )
  AND NOT EXISTS (
      SELECT 1
      FROM Sirve_A sa
      JOIN Parada_Transporte pt
          ON pt.cod_terminal = sa.cod_terminal
      WHERE sa.cod_estado = r.cod_estado
        AND sa.cod_municipio = r.cod_municipio
        AND sa.nombre_ruta = r.nombre_ruta
        AND (
            pt.estado_disponibilidad <> 'Activa'
            OR pt.nivel_accesibilidad < 4
        )
  );

-- ============================================================================
-- ÍNDICES B+-TREE DEL MÓDULO 2 (optimización de búsquedas, filtros y joins)
-- ============================================================================

CREATE INDEX IDX_M2_TRAMO_VIA_ESTADO_ACCES
    ON Tramo_Via (estado_via, accesible_mov_reducida, tipo_via);

CREATE INDEX IDX_M2_TRAMO_VIA_COORDS_INI
    ON Tramo_Via (lat_ini, lon_ini, elev_ini);

CREATE INDEX IDX_M2_TRAMO_CONDICION_COND
    ON Tramo_Condicion (cod_condicion);

CREATE INDEX IDX_M2_TRAMO_MODO_MODO
    ON Tramo_Modo (cod_modo);

CREATE INDEX IDX_M2_PARADA_ESTADO_MODO_ACCES
    ON Parada_Transporte (estado_disponibilidad, cod_modo, nivel_accesibilidad);

CREATE INDEX IDX_M2_PARADA_COORDS_3D
    ON Parada_Transporte (latitud, longitud, elevacion);

CREATE INDEX IDX_M2_ADYACENTE_A_VIA
    ON Adyacente_A (cod_via);

CREATE INDEX IDX_M2_CERCA_DE_HITO_DIST
    ON Cerca_De (cod_estado, cod_municipio, cod_parroquia, nombre_hito, distancia_m);

CREATE INDEX IDX_M2_RUTA_TIPO_DIFICULTAD
    ON Ruta (tipo_ruta, nivel_dificultad, ambito);

CREATE INDEX IDX_M2_SIRVE_A_PARADA
    ON Sirve_A (cod_terminal);

CREATE INDEX IDX_M2_ITINERARIO_PASO_PUNTO
    ON Itinerario_Paso (id_punto_itin);

CREATE INDEX IDX_M2_RECORRE_TRAMO_VIA
    ON Recorre_Tramo (cod_via);

CREATE INDEX IDX_M2_HISTORIAL_USUARIO_RUTA
    ON Historial_Recorrido (id_usuario, cod_estado, cod_municipio, nombre_ruta, completado);
