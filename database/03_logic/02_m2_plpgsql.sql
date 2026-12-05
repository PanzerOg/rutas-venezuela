-- ============================================================================
-- Archivo: 03_logic/02_m2_plpgsql.sql
-- Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
-- Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
-- Descripción: Automatización de reglas de integridad (Triggers), funciones de
--              cálculo derivado y consultas complejas (Transbordo 5 km y
--              Movilidad Accesible), y procedimientos almacenados atómicos
--              incluyendo el Motor de Ruteo Inclusivo (RF-VA-02).
--              Cumple lineamientos de cátedra: prefijos TG_/FN_/SP_, variables
--              v_/p_/r_/c_, %TYPE/%ROWTYPE, una variable por línea, cero
--              subconsultas en SELECT y cero tablas derivadas en FROM.
-- ============================================================================

-- ============================================================================
-- SECCIÓN A: FUNCIONES ALMACENADAS
-- ============================================================================

-- 1. FN_DESNIVEL_TRAMO
--    Calcula dinámicamente desnivel_m, pendiente_pct y clasificación de pendiente
--    para un tramo vial registrado (atributos derivados excluidos físicamente).
CREATE OR REPLACE FUNCTION FN_DESNIVEL_TRAMO (
    p_cod_via Tramo_Via.cod_via%TYPE
)
RETURNS TABLE (
    cod_via                 VARCHAR(30),
    longitud_m              NUMERIC(10,2),
    desnivel_m              NUMERIC(8,2),
    pendiente_pct           NUMERIC(8,2),
    clasificacion_pendiente VARCHAR(25)
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    v_cod_via Tramo_Via.cod_via%TYPE;
    v_longitud_m Tramo_Via.longitud_m%TYPE;
    v_elev_ini Tramo_Via.elev_ini%TYPE;
    v_elev_fin Tramo_Via.elev_fin%TYPE;
    v_desnivel NUMERIC(8,2);
    v_pendiente NUMERIC(8,2);
    v_clasif VARCHAR(25);
BEGIN
    SELECT tv.cod_via, tv.longitud_m, tv.elev_ini, tv.elev_fin
    INTO v_cod_via, v_longitud_m, v_elev_ini, v_elev_fin
    FROM Tramo_Via tv
    WHERE tv.cod_via = p_cod_via;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El tramo vial "%" no existe en Tramo_Via.', p_cod_via;
    END IF;

    v_desnivel := (v_elev_fin - v_elev_ini)::NUMERIC(8,2);
    v_pendiente := ROUND((ABS(v_desnivel) / v_longitud_m) * 100.0, 2);

    IF v_pendiente <= 5.00 THEN
        v_clasif := 'Plana / Suave';
    ELSIF v_pendiente <= 8.00 THEN
        v_clasif := 'Moderada / Accesible';
    ELSE
        v_clasif := 'Pronunciada';
    END IF;

    cod_via := v_cod_via;
    longitud_m := v_longitud_m;
    desnivel_m := v_desnivel;
    pendiente_pct := v_pendiente;
    clasificacion_pendiente := v_clasif;
    RETURN NEXT;
END;
$$;

-- 2. FN_TIEMPO_ACUMULADO_PASO
--    Calcula dinámicamente el atributo derivado tiempo_acumulado_min hasta un
--    paso específico de una ruta mediante cursor explícito.
CREATE OR REPLACE FUNCTION FN_TIEMPO_ACUMULADO_PASO (
    p_cod_estado    Itinerario_Paso.cod_estado%TYPE,
    p_cod_municipio Itinerario_Paso.cod_municipio%TYPE,
    p_nombre_ruta   Itinerario_Paso.nombre_ruta%TYPE,
    p_nro_paso      Itinerario_Paso.nro_paso%TYPE
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    c_pasos CURSOR FOR
        SELECT ip.nro_paso, ip.tiempo_desde_anterior_min
        FROM Itinerario_Paso ip
        WHERE ip.cod_estado = p_cod_estado
          AND ip.cod_municipio = p_cod_municipio
          AND ip.nombre_ruta = p_nombre_ruta
          AND ip.nro_paso <= p_nro_paso
        ORDER BY ip.nro_paso ASC;
    v_nro_paso Itinerario_Paso.nro_paso%TYPE;
    v_tiempo_paso Itinerario_Paso.tiempo_desde_anterior_min%TYPE;
    v_existe_objetivo BOOLEAN := FALSE;
    v_total_min INTEGER := 0;
BEGIN
    IF p_nro_paso IS NULL OR p_nro_paso < 1 THEN
        RAISE EXCEPTION 'El número de paso debe ser mayor o igual a 1.';
    END IF;

    OPEN c_pasos;
    LOOP
        FETCH c_pasos INTO v_nro_paso, v_tiempo_paso;
        EXIT WHEN NOT FOUND;

        v_total_min := v_total_min + v_tiempo_paso;
        IF v_nro_paso = p_nro_paso THEN
            v_existe_objetivo := TRUE;
        END IF;
    END LOOP;
    CLOSE c_pasos;

    IF NOT v_existe_objetivo THEN
        RAISE EXCEPTION 'No existe el paso % para la ruta "%" (% / %).',
            p_nro_paso, p_nombre_ruta, p_cod_estado, p_cod_municipio;
    END IF;

    RETURN v_total_min;
END;
$$;

-- 3. FN_PARADAS_TRANSBORDO_5KM
--    Consulta de Transbordo (M2 / Consulta 3):
--    Retorna paradas operativas dentro de un radio (default 5000 m) respecto a
--    un hito turístico, con iluminación nocturna y sin vías adyacentes en
--    'Cierre total'. Reutiliza FN_CALCULAR_DISTANCIA_3D_M del Módulo 1.
CREATE OR REPLACE FUNCTION FN_PARADAS_TRANSBORDO_5KM (
    p_cod_estado    Hito_Turistico.cod_estado%TYPE,
    p_cod_municipio Hito_Turistico.cod_municipio%TYPE,
    p_cod_parroquia Hito_Turistico.cod_parroquia%TYPE,
    p_nombre_hito   Hito_Turistico.nombre_hito%TYPE,
    p_radio_max_m   NUMERIC DEFAULT 5000.00
)
RETURNS TABLE (
    cod_terminal          VARCHAR(30),
    nombre_parada         VARCHAR(150),
    cod_modo              VARCHAR(20),
    modalidad             VARCHAR(80),
    tarifa_basica         NUMERIC(10,2),
    nivel_accesibilidad   SMALLINT,
    frecuencia_min        INTEGER,
    aforo_max             INTEGER,
    estado_disponibilidad VARCHAR(25),
    iluminacion_nocturna  BOOLEAN,
    estado_via_adyacente  TEXT,
    distancia_3d_m        NUMERIC(12,2),
    distancia_km          NUMERIC(8,2)
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    c_paradas CURSOR FOR
        SELECT
            v.cod_terminal,
            v.nombre_parada,
            v.cod_modo,
            v.modalidad,
            v.tarifa_basica,
            v.nivel_accesibilidad,
            v.frecuencia_min,
            v.aforo_max,
            v.estado_disponibilidad,
            v.iluminacion_nocturna,
            v.estado_via_adyacente,
            v.latitud,
            v.longitud,
            v.elevacion
        FROM VW_M2_PARADAS_DETALLE v
        WHERE v.estado_disponibilidad = 'Activa'
          AND v.iluminacion_nocturna = TRUE
          AND v.tiene_via_cerrada = FALSE
        ORDER BY v.cod_terminal;
    r_parada RECORD;
    v_hito_lat Hito_Turistico.latitud%TYPE;
    v_hito_lon Hito_Turistico.longitud%TYPE;
    v_hito_elev Hito_Turistico.elevacion%TYPE;
    v_dist_m NUMERIC(12,2);
BEGIN
    IF p_radio_max_m IS NULL OR p_radio_max_m <= 0 THEN
        RAISE EXCEPTION 'El radio de influencia debe ser estrictamente positivo: %', p_radio_max_m;
    END IF;

    SELECT h.latitud, h.longitud, h.elevacion
    INTO v_hito_lat, v_hito_lon, v_hito_elev
    FROM Hito_Turistico h
    WHERE h.cod_estado = p_cod_estado
      AND h.cod_municipio = p_cod_municipio
      AND h.cod_parroquia = p_cod_parroquia
      AND h.nombre_hito = p_nombre_hito;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El hito turístico "%" (% / % / %) no existe.',
            p_nombre_hito, p_cod_estado, p_cod_municipio, p_cod_parroquia;
    END IF;

    OPEN c_paradas;
    LOOP
        FETCH c_paradas INTO r_parada;
        EXIT WHEN NOT FOUND;

        v_dist_m := FN_CALCULAR_DISTANCIA_3D_M(
            v_hito_lat,
            v_hito_lon,
            v_hito_elev,
            r_parada.latitud,
            r_parada.longitud,
            r_parada.elevacion
        );

        IF v_dist_m <= p_radio_max_m THEN
            cod_terminal := r_parada.cod_terminal;
            nombre_parada := r_parada.nombre_parada;
            cod_modo := r_parada.cod_modo;
            modalidad := r_parada.modalidad;
            tarifa_basica := r_parada.tarifa_basica;
            nivel_accesibilidad := r_parada.nivel_accesibilidad;
            frecuencia_min := r_parada.frecuencia_min;
            aforo_max := r_parada.aforo_max;
            estado_disponibilidad := r_parada.estado_disponibilidad;
            iluminacion_nocturna := r_parada.iluminacion_nocturna;
            estado_via_adyacente := r_parada.estado_via_adyacente;
            distancia_3d_m := v_dist_m;
            distancia_km := ROUND((v_dist_m / 1000.0)::NUMERIC, 2);
            RETURN NEXT;
        END IF;
    END LOOP;
    CLOSE c_paradas;
END;
$$;

-- 4. FN_RUTA_ACCESIBLE_UNIVERSAL
--    Consulta de Movilidad (M2 / Consulta 6):
--    Evalúa rutas turísticas fijas con accesibilidad universal continua:
--    tramos pavimentados, operativos, accesibles y sin pendiente pronunciada,
--    más paradas activas con nivel de accesibilidad suficiente.
CREATE OR REPLACE FUNCTION FN_RUTA_ACCESIBLE_UNIVERSAL (
    p_cod_estado              Ruta.cod_estado%TYPE DEFAULT NULL,
    p_cod_municipio           Ruta.cod_municipio%TYPE DEFAULT NULL,
    p_pendiente_max_pct       NUMERIC DEFAULT 8.00,
    p_nivel_min_accesibilidad SMALLINT DEFAULT 4
)
RETURNS TABLE (
    cod_estado                VARCHAR(6),
    nombre_estado             VARCHAR(100),
    cod_municipio             VARCHAR(10),
    nombre_municipio          VARCHAR(120),
    nombre_ruta               VARCHAR(150),
    experto_curador           VARCHAR(120),
    duracion_estimada         INTEGER,
    mejor_horario_inicio      TIME,
    nivel_dificultad          VARCHAR(15),
    ambito                    VARCHAR(15),
    total_pasos               INTEGER,
    total_tramos              INTEGER,
    pendiente_maxima_ruta_pct NUMERIC(8,2),
    nivel_min_paradas         SMALLINT
)
LANGUAGE plpgsql
STABLE
AS $$
DECLARE
    c_rutas CURSOR FOR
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
          AND (p_cod_estado IS NULL OR r.cod_estado = p_cod_estado)
          AND (p_cod_municipio IS NULL OR r.cod_municipio = p_cod_municipio)
        ORDER BY e.nombre_estado, m.nombre_municipio, r.nombre_ruta;
    r_ruta RECORD;
    v_total_pasos INTEGER := 0;
    v_total_tramos INTEGER := 0;
    v_tramos_no_aptos INTEGER := 0;
    v_paradas_no_aptas INTEGER := 0;
    v_pendiente_max NUMERIC(8,2) := 0.00;
    v_min_acces_itin SMALLINT;
    v_min_acces_sirve SMALLINT;
    v_min_acces_final SMALLINT;
BEGIN
    IF p_pendiente_max_pct IS NULL OR p_pendiente_max_pct <= 0 THEN
        RAISE EXCEPTION 'La pendiente máxima permitida debe ser mayor a 0.';
    END IF;
    IF p_nivel_min_accesibilidad IS NULL OR p_nivel_min_accesibilidad < 0 OR p_nivel_min_accesibilidad > 5 THEN
        RAISE EXCEPTION 'El nivel mínimo de accesibilidad debe estar entre 0 y 5.';
    END IF;

    OPEN c_rutas;
    LOOP
        FETCH c_rutas INTO r_ruta;
        EXIT WHEN NOT FOUND;

        SELECT COUNT(*)
        INTO v_total_pasos
        FROM Itinerario_Paso ip
        WHERE ip.cod_estado = r_ruta.cod_estado
          AND ip.cod_municipio = r_ruta.cod_municipio
          AND ip.nombre_ruta = r_ruta.nombre_ruta;

        SELECT COUNT(*), COALESCE(MAX(ROUND((ABS(tv.elev_fin - tv.elev_ini) / tv.longitud_m) * 100.0, 2)), 0.00)
        INTO v_total_tramos, v_pendiente_max
        FROM Recorre_Tramo rt
        JOIN Tramo_Via tv
            ON tv.cod_via = rt.cod_via
        WHERE rt.cod_estado = r_ruta.cod_estado
          AND rt.cod_municipio = r_ruta.cod_municipio
          AND rt.nombre_ruta = r_ruta.nombre_ruta;

        IF v_total_pasos = 0 OR v_total_tramos = 0 THEN
            CONTINUE;
        END IF;

        SELECT COUNT(*)
        INTO v_tramos_no_aptos
        FROM Recorre_Tramo rt
        JOIN Tramo_Via tv
            ON tv.cod_via = rt.cod_via
        WHERE rt.cod_estado = r_ruta.cod_estado
          AND rt.cod_municipio = r_ruta.cod_municipio
          AND rt.nombre_ruta = r_ruta.nombre_ruta
          AND (
              tv.estado_via <> 'Operativa'
              OR tv.accesible_mov_reducida = FALSE
              OR ROUND((ABS(tv.elev_fin - tv.elev_ini) / tv.longitud_m) * 100.0, 2) > p_pendiente_max_pct
              OR NOT EXISTS (
                  SELECT 1
                  FROM Tramo_Condicion tc
                  JOIN Condicion_Terreno ct
                      ON ct.cod_condicion = tc.cod_condicion
                  WHERE tc.cod_via = tv.cod_via
                    AND LOWER(ct.descripcion) LIKE '%paviment%'
              )
          );

        IF v_tramos_no_aptos > 0 THEN
            CONTINUE;
        END IF;

        SELECT COUNT(*), MIN(pt.nivel_accesibilidad)
        INTO v_paradas_no_aptas, v_min_acces_itin
        FROM Itinerario_Paso ip
        JOIN Parada_Transporte pt
            ON pt.id_punto_itin = ip.id_punto_itin
        WHERE ip.cod_estado = r_ruta.cod_estado
          AND ip.cod_municipio = r_ruta.cod_municipio
          AND ip.nombre_ruta = r_ruta.nombre_ruta
          AND (
              pt.estado_disponibilidad <> 'Activa'
              OR pt.nivel_accesibilidad < p_nivel_min_accesibilidad
          );

        IF v_paradas_no_aptas > 0 THEN
            CONTINUE;
        END IF;

        SELECT COUNT(*)
        INTO v_paradas_no_aptas
        FROM Sirve_A sa
        JOIN Parada_Transporte pt
            ON pt.cod_terminal = sa.cod_terminal
        WHERE sa.cod_estado = r_ruta.cod_estado
          AND sa.cod_municipio = r_ruta.cod_municipio
          AND sa.nombre_ruta = r_ruta.nombre_ruta
          AND (
              pt.estado_disponibilidad <> 'Activa'
              OR pt.nivel_accesibilidad < p_nivel_min_accesibilidad
          );

        IF v_paradas_no_aptas > 0 THEN
            CONTINUE;
        END IF;

        SELECT MIN(pt.nivel_accesibilidad)
        INTO v_min_acces_itin
        FROM Itinerario_Paso ip
        JOIN Parada_Transporte pt
            ON pt.id_punto_itin = ip.id_punto_itin
        WHERE ip.cod_estado = r_ruta.cod_estado
          AND ip.cod_municipio = r_ruta.cod_municipio
          AND ip.nombre_ruta = r_ruta.nombre_ruta;

        SELECT MIN(pt.nivel_accesibilidad)
        INTO v_min_acces_sirve
        FROM Sirve_A sa
        JOIN Parada_Transporte pt
            ON pt.cod_terminal = sa.cod_terminal
        WHERE sa.cod_estado = r_ruta.cod_estado
          AND sa.cod_municipio = r_ruta.cod_municipio
          AND sa.nombre_ruta = r_ruta.nombre_ruta;

        v_min_acces_final := LEAST(
            COALESCE(v_min_acces_itin, 5::SMALLINT),
            COALESCE(v_min_acces_sirve, 5::SMALLINT)
        );

        cod_estado := r_ruta.cod_estado;
        nombre_estado := r_ruta.nombre_estado;
        cod_municipio := r_ruta.cod_municipio;
        nombre_municipio := r_ruta.nombre_municipio;
        nombre_ruta := r_ruta.nombre_ruta;
        experto_curador := r_ruta.experto_curador;
        duracion_estimada := r_ruta.duracion_estimada;
        mejor_horario_inicio := r_ruta.mejor_horario_inicio;
        nivel_dificultad := r_ruta.nivel_dificultad;
        ambito := r_ruta.ambito;
        total_pasos := v_total_pasos;
        total_tramos := v_total_tramos;
        pendiente_maxima_ruta_pct := v_pendiente_max;
        nivel_min_paradas := v_min_acces_final;
        RETURN NEXT;
    END LOOP;
    CLOSE c_rutas;
END;
$$;

-- ============================================================================
-- SECCIÓN B: TRIGGERS DE INTEGRIDAD (EVENTO - CONDICIÓN - ACCIÓN)
-- ============================================================================

-- 1A. TG_SINCRONIZAR_CIERRE_VIA (RR-M2-01 / RN-M2-01):
--     Si un tramo vial pasa a 'Cierre total', las paradas adyacentes en estado
--     'Activa' pasan automáticamente a 'En mantenimiento'.
CREATE OR REPLACE FUNCTION FN_TG_SINCRONIZAR_CIERRE_VIA ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.estado_via = 'Cierre total'
       AND OLD.estado_via IS DISTINCT FROM 'Cierre total' THEN
        UPDATE Parada_Transporte pt
        SET estado_disponibilidad = 'En mantenimiento'
        WHERE pt.estado_disponibilidad = 'Activa'
          AND EXISTS (
              SELECT 1
              FROM Adyacente_A ady
              WHERE ady.cod_terminal = pt.cod_terminal
                AND ady.cod_via = NEW.cod_via
          );
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_SINCRONIZAR_CIERRE_VIA
AFTER UPDATE OF estado_via ON Tramo_Via
FOR EACH ROW
EXECUTE FUNCTION FN_TG_SINCRONIZAR_CIERRE_VIA();

-- 1B. TG_VALIDAR_PARADA_OPERATIVIDAD (RR-M2-01):
--     Impide activar una parada si alguna vía adyacente presenta 'Cierre total'.
CREATE OR REPLACE FUNCTION FN_TG_VALIDAR_PARADA_OPERATIVIDAD ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_vias_cerradas INTEGER := 0;
BEGIN
    IF NEW.estado_disponibilidad = 'Activa' THEN
        SELECT COUNT(*)
        INTO v_vias_cerradas
        FROM Adyacente_A ady
        JOIN Tramo_Via tv
            ON tv.cod_via = ady.cod_via
        WHERE ady.cod_terminal = NEW.cod_terminal
          AND tv.estado_via = 'Cierre total';

        IF v_vias_cerradas > 0 THEN
            RAISE EXCEPTION 'RR-M2-01: La parada "%" no puede estar Activa porque posee % vía(s) adyacente(s) en Cierre total.',
                NEW.cod_terminal, v_vias_cerradas;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_VALIDAR_PARADA_OPERATIVIDAD
BEFORE INSERT OR UPDATE OF estado_disponibilidad ON Parada_Transporte
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_PARADA_OPERATIVIDAD();

-- 1C. TG_VALIDAR_ADYACENTE_CIERRE_VIA (RR-M2-01):
--     Impide vincular una parada Activa a un tramo vial con 'Cierre total'.
CREATE OR REPLACE FUNCTION FN_TG_VALIDAR_ADYACENTE_CIERRE_VIA ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_estado_via Tramo_Via.estado_via%TYPE;
    v_estado_parada Parada_Transporte.estado_disponibilidad%TYPE;
BEGIN
    SELECT tv.estado_via
    INTO v_estado_via
    FROM Tramo_Via tv
    WHERE tv.cod_via = NEW.cod_via;

    SELECT pt.estado_disponibilidad
    INTO v_estado_parada
    FROM Parada_Transporte pt
    WHERE pt.cod_terminal = NEW.cod_terminal;

    IF v_estado_via = 'Cierre total' AND v_estado_parada = 'Activa' THEN
        RAISE EXCEPTION 'RR-M2-01: No se puede asociar la parada Activa "%" al tramo "%" porque presenta Cierre total.',
            NEW.cod_terminal, NEW.cod_via;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_VALIDAR_ADYACENTE_CIERRE_VIA
BEFORE INSERT OR UPDATE ON Adyacente_A
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_ADYACENTE_CIERRE_VIA();

-- 2A. TG_VALIDAR_SIRVE_A_OPERATIVIDAD (RN-M2-11 / RR-M2-09):
--     Bloquea vincular en Sirve_A una parada no Activa, sin vías adyacentes
--     en Adyacente_A o con alguna vía adyacente en 'Cierre total'.
CREATE OR REPLACE FUNCTION FN_TG_VALIDAR_SIRVE_A_OPERATIVIDAD ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_estado_parada Parada_Transporte.estado_disponibilidad%TYPE;
    v_total_vias INTEGER := 0;
    v_vias_cerradas INTEGER := 0;
BEGIN
    SELECT pt.estado_disponibilidad
    INTO v_estado_parada
    FROM Parada_Transporte pt
    WHERE pt.cod_terminal = NEW.cod_terminal;

    IF v_estado_parada <> 'Activa' THEN
        RAISE EXCEPTION 'RR-M2-09: La parada "%" no puede asociarse en Sirve_A porque su estado es "%".',
            NEW.cod_terminal, v_estado_parada;
    END IF;

    SELECT COUNT(*)
    INTO v_total_vias
    FROM Adyacente_A ady
    WHERE ady.cod_terminal = NEW.cod_terminal;

    IF v_total_vias = 0 THEN
        RAISE EXCEPTION 'RR-M2-09: La parada "%" debe tener al menos una vía asociada en Adyacente_A antes de vincularse en Sirve_A.',
            NEW.cod_terminal;
    END IF;

    SELECT COUNT(*)
    INTO v_vias_cerradas
    FROM Adyacente_A ady
    JOIN Tramo_Via tv
        ON tv.cod_via = ady.cod_via
    WHERE ady.cod_terminal = NEW.cod_terminal
      AND tv.estado_via = 'Cierre total';

    IF v_vias_cerradas > 0 THEN
        RAISE EXCEPTION 'RR-M2-09: La parada "%" no puede ofrecerse en Sirve_A porque tiene % vía(s) adyacente(s) con Cierre total.',
            NEW.cod_terminal, v_vias_cerradas;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_VALIDAR_SIRVE_A_OPERATIVIDAD
BEFORE INSERT OR UPDATE ON Sirve_A
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_SIRVE_A_OPERATIVIDAD();

-- 2B. TG_VALIDAR_PARADA_MIN_VIA (RR-M2-09 participación 1,N en Adyacente_A):
--     Trigger diferido al COMMIT: toda parada registrada debe poseer al menos
--     una vía adyacente en Adyacente_A.
CREATE OR REPLACE FUNCTION FN_TG_VALIDAR_PARADA_MIN_VIA ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_terminal Parada_Transporte.cod_terminal%TYPE;
    v_existe_parada BOOLEAN := FALSE;
    v_total_vias INTEGER := 0;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_cod_terminal := OLD.cod_terminal;
    ELSE
        v_cod_terminal := NEW.cod_terminal;
    END IF;

    SELECT TRUE
    INTO v_existe_parada
    FROM Parada_Transporte pt
    WHERE pt.cod_terminal = v_cod_terminal;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT COUNT(*)
    INTO v_total_vias
    FROM Adyacente_A ady
    WHERE ady.cod_terminal = v_cod_terminal;

    IF v_total_vias = 0 THEN
        RAISE EXCEPTION 'RR-M2-09: La parada "%" debe estar asociada al menos a una vía adyacente en Adyacente_A.',
            v_cod_terminal;
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER TG_VALIDAR_PARADA_MIN_VIA_PARADA
AFTER INSERT ON Parada_Transporte
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_PARADA_MIN_VIA();

CREATE CONSTRAINT TRIGGER TG_VALIDAR_PARADA_MIN_VIA_ADY
AFTER DELETE OR UPDATE ON Adyacente_A
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_PARADA_MIN_VIA();

-- 3A. TG_CONTINUIDAD_ITINERARIO (RR-M2-02 — inserción secuencial estricta):
--     Si se inserta un paso N > 1, debe existir obligatoriamente el paso N - 1.
CREATE OR REPLACE FUNCTION FN_TG_CONTINUIDAD_ITINERARIO ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_existe_anterior BOOLEAN := FALSE;
BEGIN
    IF NEW.nro_paso > 1 THEN
        SELECT TRUE
        INTO v_existe_anterior
        FROM Itinerario_Paso ip
        WHERE ip.cod_estado = NEW.cod_estado
          AND ip.cod_municipio = NEW.cod_municipio
          AND ip.nombre_ruta = NEW.nombre_ruta
          AND ip.nro_paso = NEW.nro_paso - 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'RR-M2-02: No se puede insertar el paso % en la ruta "%" sin que exista previamente el paso %.',
                NEW.nro_paso, NEW.nombre_ruta, NEW.nro_paso - 1;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_CONTINUIDAD_ITINERARIO
BEFORE INSERT ON Itinerario_Paso
FOR EACH ROW
EXECUTE FUNCTION FN_TG_CONTINUIDAD_ITINERARIO();

-- 3B. TG_CONTINUIDAD_ITINERARIO_SIN_HUECOS (RR-M2-02 — integridad tras DELETE/UPDATE):
--     Garantiza al COMMIT que la secuencia restante de una ruta sea continua 1..K sin saltos.
CREATE OR REPLACE FUNCTION FN_TG_CONTINUIDAD_ITINERARIO_SIN_HUECOS ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_estado Itinerario_Paso.cod_estado%TYPE;
    v_cod_municipio Itinerario_Paso.cod_municipio%TYPE;
    v_nombre_ruta Itinerario_Paso.nombre_ruta%TYPE;
    v_total INTEGER := 0;
    v_min_paso INTEGER := 0;
    v_max_paso INTEGER := 0;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_cod_estado := OLD.cod_estado;
        v_cod_municipio := OLD.cod_municipio;
        v_nombre_ruta := OLD.nombre_ruta;
    ELSE
        v_cod_estado := NEW.cod_estado;
        v_cod_municipio := NEW.cod_municipio;
        v_nombre_ruta := NEW.nombre_ruta;
    END IF;

    SELECT COUNT(*), COALESCE(MIN(ip.nro_paso), 0), COALESCE(MAX(ip.nro_paso), 0)
    INTO v_total, v_min_paso, v_max_paso
    FROM Itinerario_Paso ip
    WHERE ip.cod_estado = v_cod_estado
      AND ip.cod_municipio = v_cod_municipio
      AND ip.nombre_ruta = v_nombre_ruta;

    IF v_total > 0 AND (v_min_paso <> 1 OR v_total <> v_max_paso) THEN
        RAISE EXCEPTION 'RR-M2-02: La secuencia de pasos de la ruta "%" presenta huecos (total=%, min=%, max=%).',
            v_nombre_ruta, v_total, v_min_paso, v_max_paso;
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER TG_CONTINUIDAD_ITINERARIO_SIN_HUECOS
AFTER DELETE OR UPDATE OF nro_paso ON Itinerario_Paso
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_CONTINUIDAD_ITINERARIO_SIN_HUECOS();

-- 4. TG_EXCLUSIVIDAD_CATEGORIAS_M2 (RR-M2-04, RR-M3-07, RR-M3-13):
--    Lado recíproco del XOR de categorías U desde M2 hacia Hito_Turistico (M1).
CREATE OR REPLACE FUNCTION FN_TG_EXCLUSIVIDAD_CATEGORIAS_M2 ()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_cnt INTEGER := 0;
BEGIN
    IF TG_TABLE_NAME = 'parada_transporte' THEN
        SELECT COUNT(*)
        INTO v_cnt
        FROM Hito_Turistico h
        WHERE h.id_punto_itin = NEW.id_punto_itin;

        IF v_cnt > 0 THEN
            RAISE EXCEPTION 'RR-M2-04: Exclusividad Punto_Itinerario violada; id_punto_itin % ya pertenece a Hito_Turistico.',
                NEW.id_punto_itin;
        END IF;
    ELSIF TG_TABLE_NAME = 'tramo_via' THEN
        SELECT COUNT(*)
        INTO v_cnt
        FROM Hito_Turistico h
        WHERE h.id_elem_afectable = NEW.id_elem_afectable;

        IF v_cnt > 0 THEN
            RAISE EXCEPTION 'RR-M3-07: Exclusividad Elemento_Afectable violada; id_elem_afectable % ya pertenece a Hito_Turistico.',
                NEW.id_elem_afectable;
        END IF;
    ELSIF TG_TABLE_NAME = 'ruta' THEN
        SELECT COUNT(*)
        INTO v_cnt
        FROM Hito_Turistico h
        WHERE h.id_obj_evaluable = NEW.id_obj_evaluable;

        IF v_cnt > 0 THEN
            RAISE EXCEPTION 'RR-M3-13: Exclusividad Objeto_Evaluable violada; id_obj_evaluable % ya pertenece a Hito_Turistico.',
                NEW.id_obj_evaluable;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_EXCLUSIVIDAD_CATEGORIAS_M2_PARADA
BEFORE INSERT OR UPDATE OF id_punto_itin ON Parada_Transporte
FOR EACH ROW
EXECUTE FUNCTION FN_TG_EXCLUSIVIDAD_CATEGORIAS_M2();

CREATE TRIGGER TG_EXCLUSIVIDAD_CATEGORIAS_M2_TRAMO
BEFORE INSERT OR UPDATE OF id_elem_afectable ON Tramo_Via
FOR EACH ROW
EXECUTE FUNCTION FN_TG_EXCLUSIVIDAD_CATEGORIAS_M2();

CREATE TRIGGER TG_EXCLUSIVIDAD_CATEGORIAS_M2_RUTA
BEFORE INSERT OR UPDATE OF id_obj_evaluable ON Ruta
FOR EACH ROW
EXECUTE FUNCTION FN_TG_EXCLUSIVIDAD_CATEGORIAS_M2();

-- 5A. TG_EXCLUSIVIDAD_RUTA (Especialización disjunta Ruta_Fija vs Ruta_Dinamica):
--     Valida correspondencia estricta con Ruta.tipo_ruta y exclusión mutua.
CREATE OR REPLACE FUNCTION FN_TG_EXCLUSIVIDAD_RUTA ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_tipo_ruta Ruta.tipo_ruta%TYPE;
    v_cnt_otra INTEGER := 0;
BEGIN
    SELECT r.tipo_ruta
    INTO v_tipo_ruta
    FROM Ruta r
    WHERE r.cod_estado = NEW.cod_estado
      AND r.cod_municipio = NEW.cod_municipio
      AND r.nombre_ruta = NEW.nombre_ruta;

    IF TG_TABLE_NAME = 'ruta_fija' THEN
        IF v_tipo_ruta <> 'Fija' THEN
            RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta "%" tiene tipo_ruta "%" y no puede registrarse en Ruta_Fija.',
                NEW.nombre_ruta, v_tipo_ruta;
        END IF;

        SELECT COUNT(*)
        INTO v_cnt_otra
        FROM Ruta_Dinamica rd
        WHERE rd.cod_estado = NEW.cod_estado
          AND rd.cod_municipio = NEW.cod_municipio
          AND rd.nombre_ruta = NEW.nombre_ruta;

        IF v_cnt_otra > 0 THEN
            RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta "%" ya existe en Ruta_Dinamica (disjunción violada).',
                NEW.nombre_ruta;
        END IF;
    ELSIF TG_TABLE_NAME = 'ruta_dinamica' THEN
        IF v_tipo_ruta <> 'Dinamica' THEN
            RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta "%" tiene tipo_ruta "%" y no puede registrarse en Ruta_Dinamica.',
                NEW.nombre_ruta, v_tipo_ruta;
        END IF;

        SELECT COUNT(*)
        INTO v_cnt_otra
        FROM Ruta_Fija rf
        WHERE rf.cod_estado = NEW.cod_estado
          AND rf.cod_municipio = NEW.cod_municipio
          AND rf.nombre_ruta = NEW.nombre_ruta;

        IF v_cnt_otra > 0 THEN
            RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta "%" ya existe en Ruta_Fija (disjunción violada).',
                NEW.nombre_ruta;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_EXCLUSIVIDAD_RUTA_FIJA
BEFORE INSERT OR UPDATE ON Ruta_Fija
FOR EACH ROW
EXECUTE FUNCTION FN_TG_EXCLUSIVIDAD_RUTA();

CREATE TRIGGER TG_EXCLUSIVIDAD_RUTA_DINAMICA
BEFORE INSERT OR UPDATE ON Ruta_Dinamica
FOR EACH ROW
EXECUTE FUNCTION FN_TG_EXCLUSIVIDAD_RUTA();

-- 5B. TG_TOTALIDAD_RUTA (Especialización total diferida al COMMIT):
--     Toda fila viva en Ruta debe pertenecer exactamente a la subclase indicada
--     por su tipo_ruta ('Fija' -> Ruta_Fija, 'Dinamica' -> Ruta_Dinamica).
CREATE OR REPLACE FUNCTION FN_TG_TOTALIDAD_RUTA ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_estado Ruta.cod_estado%TYPE;
    v_cod_municipio Ruta.cod_municipio%TYPE;
    v_nombre_ruta Ruta.nombre_ruta%TYPE;
    v_tipo_ruta Ruta.tipo_ruta%TYPE;
    v_en_fija INTEGER := 0;
    v_en_dinamica INTEGER := 0;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_cod_estado := OLD.cod_estado;
        v_cod_municipio := OLD.cod_municipio;
        v_nombre_ruta := OLD.nombre_ruta;
    ELSE
        v_cod_estado := NEW.cod_estado;
        v_cod_municipio := NEW.cod_municipio;
        v_nombre_ruta := NEW.nombre_ruta;
    END IF;

    SELECT r.tipo_ruta
    INTO v_tipo_ruta
    FROM Ruta r
    WHERE r.cod_estado = v_cod_estado
      AND r.cod_municipio = v_cod_municipio
      AND r.nombre_ruta = v_nombre_ruta;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT COUNT(*)
    INTO v_en_fija
    FROM Ruta_Fija rf
    WHERE rf.cod_estado = v_cod_estado
      AND rf.cod_municipio = v_cod_municipio
      AND rf.nombre_ruta = v_nombre_ruta;

    SELECT COUNT(*)
    INTO v_en_dinamica
    FROM Ruta_Dinamica rd
    WHERE rd.cod_estado = v_cod_estado
      AND rd.cod_municipio = v_cod_municipio
      AND rd.nombre_ruta = v_nombre_ruta;

    IF v_tipo_ruta = 'Fija' AND (v_en_fija <> 1 OR v_en_dinamica <> 0) THEN
        RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta Fija "%" debe existir exclusivamente en Ruta_Fija.',
            v_nombre_ruta;
    ELSIF v_tipo_ruta = 'Dinamica' AND (v_en_dinamica <> 1 OR v_en_fija <> 0) THEN
        RAISE EXCEPTION 'TG_EXCLUSIVIDAD_RUTA: La ruta Dinamica "%" debe existir exclusivamente en Ruta_Dinamica.',
            v_nombre_ruta;
    END IF;

    RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER TG_TOTALIDAD_RUTA
AFTER INSERT OR UPDATE OF tipo_ruta ON Ruta
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_TOTALIDAD_RUTA();

CREATE CONSTRAINT TRIGGER TG_TOTALIDAD_RUTA_FIJA_DEL
AFTER DELETE ON Ruta_Fija
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_TOTALIDAD_RUTA();

CREATE CONSTRAINT TRIGGER TG_TOTALIDAD_RUTA_DINAMICA_DEL
AFTER DELETE ON Ruta_Dinamica
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION FN_TG_TOTALIDAD_RUTA();

-- 6. TG_VALIDAR_HISTORIAL_PASO (Integridad inter-tabla de Historial_Paso — RF-CRUD-08):
--    Garantiza que cada paso registrado en un recorrido:
--    a) Tenga fecha_hora_llegada coherente con fecha_hora_inicio (y fecha_hora_fin) del recorrido.
--    b) Corresponda exactamente al (nro_paso, id_punto_itin) del Itinerario_Paso de esa ruta.
--    c) Respete el orden cronológico paso a paso (si nro_paso > 1, debe existir nro_paso - 1
--       con fecha_hora_llegada <= NEW.fecha_hora_llegada).
CREATE OR REPLACE FUNCTION FN_TG_VALIDAR_HISTORIAL_PASO ()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_fecha_inicio Historial_Recorrido.fecha_hora_inicio%TYPE;
    v_fecha_fin Historial_Recorrido.fecha_hora_fin%TYPE;
    v_cod_estado Historial_Recorrido.cod_estado%TYPE;
    v_cod_municipio Historial_Recorrido.cod_municipio%TYPE;
    v_nombre_ruta Historial_Recorrido.nombre_ruta%TYPE;
    v_punto_esperado Itinerario_Paso.id_punto_itin%TYPE;
    v_llegada_anterior Historial_Paso.fecha_hora_llegada%TYPE;
BEGIN
    SELECT
        hr.fecha_hora_inicio,
        hr.fecha_hora_fin,
        hr.cod_estado,
        hr.cod_municipio,
        hr.nombre_ruta
    INTO
        v_fecha_inicio,
        v_fecha_fin,
        v_cod_estado,
        v_cod_municipio,
        v_nombre_ruta
    FROM Historial_Recorrido hr
    WHERE hr.id_recorrido = NEW.id_recorrido;

    IF NEW.fecha_hora_llegada < v_fecha_inicio THEN
        RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: La llegada (%) no puede ser anterior al inicio del recorrido (%).',
            NEW.fecha_hora_llegada, v_fecha_inicio;
    END IF;

    IF v_fecha_fin IS NOT NULL AND NEW.fecha_hora_llegada > v_fecha_fin THEN
        RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: La llegada (%) no puede ser posterior al fin del recorrido (%).',
            NEW.fecha_hora_llegada, v_fecha_fin;
    END IF;

    SELECT ip.id_punto_itin
    INTO v_punto_esperado
    FROM Itinerario_Paso ip
    WHERE ip.cod_estado = v_cod_estado
      AND ip.cod_municipio = v_cod_municipio
      AND ip.nombre_ruta = v_nombre_ruta
      AND ip.nro_paso = NEW.nro_paso;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: El paso % no existe en el itinerario de la ruta "%".',
            NEW.nro_paso, v_nombre_ruta;
    END IF;

    IF v_punto_esperado <> NEW.id_punto_itin THEN
        RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: El punto % no corresponde al punto esperado (%) del paso % en "%".',
            NEW.id_punto_itin, v_punto_esperado, NEW.nro_paso, v_nombre_ruta;
    END IF;

    IF NEW.nro_paso > 1 THEN
        SELECT hp.fecha_hora_llegada
        INTO v_llegada_anterior
        FROM Historial_Paso hp
        WHERE hp.id_recorrido = NEW.id_recorrido
          AND hp.nro_paso = NEW.nro_paso - 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: Debe registrar el paso % del recorrido % antes del paso %.',
                NEW.nro_paso - 1, NEW.id_recorrido, NEW.nro_paso;
        END IF;

        IF NEW.fecha_hora_llegada < v_llegada_anterior THEN
            RAISE EXCEPTION 'TG_VALIDAR_HISTORIAL_PASO: La llegada del paso % (%) es anterior a la del paso % (%).',
                NEW.nro_paso, NEW.fecha_hora_llegada, NEW.nro_paso - 1, v_llegada_anterior;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER TG_VALIDAR_HISTORIAL_PASO
BEFORE INSERT OR UPDATE ON Historial_Paso
FOR EACH ROW
EXECUTE FUNCTION FN_TG_VALIDAR_HISTORIAL_PASO();

-- ============================================================================
-- SECCIÓN C: PROCEDIMIENTOS ALMACENADOS TRANSACCIONALES
-- ============================================================================

-- 1. SP_REGISTRAR_TRAMO_VIA_COMPLETO
--    Alta atómica de Elemento_Afectable + Tramo_Via + condiciones y modos.
CREATE OR REPLACE PROCEDURE SP_REGISTRAR_TRAMO_VIA_COMPLETO (
    IN  p_cod_via                Tramo_Via.cod_via%TYPE,
    IN  p_nombre_via             Tramo_Via.nombre_via%TYPE,
    IN  p_tipo_via               Tramo_Via.tipo_via%TYPE,
    IN  p_longitud_m             Tramo_Via.longitud_m%TYPE,
    IN  p_estado_via             Tramo_Via.estado_via%TYPE,
    IN  p_accesible_mov_reducida Tramo_Via.accesible_mov_reducida%TYPE,
    IN  p_lat_ini                Tramo_Via.lat_ini%TYPE,
    IN  p_lon_ini                Tramo_Via.lon_ini%TYPE,
    IN  p_elev_ini               Tramo_Via.elev_ini%TYPE,
    IN  p_lat_fin                Tramo_Via.lat_fin%TYPE,
    IN  p_lon_fin                Tramo_Via.lon_fin%TYPE,
    IN  p_elev_fin               Tramo_Via.elev_fin%TYPE,
    IN    p_condiciones            VARCHAR[] DEFAULT NULL,
    IN    p_modos                  VARCHAR[] DEFAULT NULL,
    INOUT p_id_elem_afectable      Elemento_Afectable.id_elem_afectable%TYPE DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_cond Condicion_Terreno.cod_condicion%TYPE;
    v_cod_modo Modo_Transporte.cod_modo%TYPE;
BEGIN
    INSERT INTO Elemento_Afectable DEFAULT VALUES
    RETURNING id_elem_afectable INTO p_id_elem_afectable;

    INSERT INTO Tramo_Via (
        cod_via,
        nombre_via,
        tipo_via,
        longitud_m,
        estado_via,
        accesible_mov_reducida,
        lat_ini,
        lon_ini,
        elev_ini,
        lat_fin,
        lon_fin,
        elev_fin,
        id_elem_afectable
    ) VALUES (
        p_cod_via,
        p_nombre_via,
        p_tipo_via,
        p_longitud_m,
        p_estado_via,
        p_accesible_mov_reducida,
        p_lat_ini,
        p_lon_ini,
        p_elev_ini,
        p_lat_fin,
        p_lon_fin,
        p_elev_fin,
        p_id_elem_afectable
    );

    IF p_condiciones IS NOT NULL THEN
        FOREACH v_cod_cond IN ARRAY p_condiciones LOOP
            INSERT INTO Tramo_Condicion (cod_via, cod_condicion)
            VALUES (p_cod_via, v_cod_cond)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;

    IF p_modos IS NOT NULL THEN
        FOREACH v_cod_modo IN ARRAY p_modos LOOP
            INSERT INTO Tramo_Modo (cod_via, cod_modo)
            VALUES (p_cod_via, v_cod_modo)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;
END;
$$;

-- 2. SP_REGISTRAR_PARADA_COMPLETA
--    Alta atómica de Punto_Itinerario + Parada_Transporte + vías en Adyacente_A.
CREATE OR REPLACE PROCEDURE SP_REGISTRAR_PARADA_COMPLETA (
    IN  p_cod_terminal          Parada_Transporte.cod_terminal%TYPE,
    IN  p_nombre_parada         Parada_Transporte.nombre_parada%TYPE,
    IN  p_cod_modo              Parada_Transporte.cod_modo%TYPE,
    IN  p_tarifa_basica         Parada_Transporte.tarifa_basica%TYPE,
    IN  p_nivel_accesibilidad   Parada_Transporte.nivel_accesibilidad%TYPE,
    IN  p_hora_apertura         Parada_Transporte.hora_apertura%TYPE,
    IN  p_hora_cierre           Parada_Transporte.hora_cierre%TYPE,
    IN  p_estado_disponibilidad Parada_Transporte.estado_disponibilidad%TYPE,
    IN  p_frecuencia_min        Parada_Transporte.frecuencia_min%TYPE,
    IN  p_aforo_max             Parada_Transporte.aforo_max%TYPE,
    IN  p_latitud               Parada_Transporte.latitud%TYPE,
    IN  p_longitud              Parada_Transporte.longitud%TYPE,
    IN  p_elevacion             Parada_Transporte.elevacion%TYPE,
    IN  p_techo                 Parada_Transporte.techo%TYPE,
    IN  p_iluminacion_nocturna  Parada_Transporte.iluminacion_nocturna%TYPE,
    IN  p_taquilla              Parada_Transporte.taquilla%TYPE,
    IN  p_vigilancia            Parada_Transporte.vigilancia%TYPE,
    IN  p_estac_transferencia   Parada_Transporte.estac_transferencia%TYPE,
    IN  p_resguardo_bicicletas  Parada_Transporte.resguardo_bicicletas%TYPE,
    IN  p_cod_vias              VARCHAR[],
    OUT p_id_punto_itin         Punto_Itinerario.id_punto_itin%TYPE
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_cod_via Tramo_Via.cod_via%TYPE;
BEGIN
    IF p_cod_vias IS NULL OR COALESCE(ARRAY_LENGTH(p_cod_vias, 1), 0) = 0 THEN
        RAISE EXCEPTION 'RR-M2-09: Debe asociar al menos una vía adyacente al registrar la parada "%".',
            p_cod_terminal;
    END IF;

    INSERT INTO Punto_Itinerario DEFAULT VALUES
    RETURNING id_punto_itin INTO p_id_punto_itin;

    INSERT INTO Parada_Transporte (
        cod_terminal,
        nombre_parada,
        cod_modo,
        tarifa_basica,
        nivel_accesibilidad,
        hora_apertura,
        hora_cierre,
        estado_disponibilidad,
        frecuencia_min,
        aforo_max,
        latitud,
        longitud,
        elevacion,
        techo,
        iluminacion_nocturna,
        taquilla,
        vigilancia,
        estac_transferencia,
        resguardo_bicicletas,
        id_punto_itin
    ) VALUES (
        p_cod_terminal,
        p_nombre_parada,
        p_cod_modo,
        p_tarifa_basica,
        p_nivel_accesibilidad,
        p_hora_apertura,
        p_hora_cierre,
        p_estado_disponibilidad,
        p_frecuencia_min,
        p_aforo_max,
        p_latitud,
        p_longitud,
        p_elevacion,
        p_techo,
        p_iluminacion_nocturna,
        p_taquilla,
        p_vigilancia,
        p_estac_transferencia,
        p_resguardo_bicicletas,
        p_id_punto_itin
    );

    FOREACH v_cod_via IN ARRAY p_cod_vias LOOP
        INSERT INTO Adyacente_A (cod_terminal, cod_via)
        VALUES (p_cod_terminal, v_cod_via)
        ON CONFLICT DO NOTHING;
    END LOOP;
END;
$$;

-- 3. SP_REGISTRAR_RUTA_COMPLETA
--    Alta atómica de Objeto_Evaluable + Ruta + subclase (Ruta_Fija o Ruta_Dinamica)
--    + categorías y modos preferidos.
CREATE OR REPLACE PROCEDURE SP_REGISTRAR_RUTA_COMPLETA (
    IN  p_cod_estado           Ruta.cod_estado%TYPE,
    IN  p_cod_municipio        Ruta.cod_municipio%TYPE,
    IN  p_nombre_ruta          Ruta.nombre_ruta%TYPE,
    IN  p_duracion_estimada    Ruta.duracion_estimada%TYPE,
    IN  p_mejor_horario_inicio Ruta.mejor_horario_inicio%TYPE,
    IN  p_nivel_dificultad     Ruta.nivel_dificultad%TYPE,
    IN  p_ambito               Ruta.ambito%TYPE,
    IN  p_tipo_ruta            Ruta.tipo_ruta%TYPE,
    IN  p_experto_curador      Ruta_Fija.experto_curador%TYPE DEFAULT NULL,
    IN  p_id_usuario           Ruta_Dinamica.id_usuario%TYPE DEFAULT NULL,
    IN    p_categorias           INTEGER[] DEFAULT NULL,
    IN    p_modos_preferidos     VARCHAR[] DEFAULT NULL,
    INOUT p_id_obj_evaluable     Objeto_Evaluable.id_obj_evaluable%TYPE DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    v_id_cat Categoria.id_categoria%TYPE;
    v_cod_modo Modo_Transporte.cod_modo%TYPE;
BEGIN
    IF p_tipo_ruta = 'Fija' AND (p_experto_curador IS NULL OR TRIM(p_experto_curador) = '') THEN
        RAISE EXCEPTION 'Debe indicar el experto_curador para registrar la ruta fija "%".', p_nombre_ruta;
    END IF;
    IF p_tipo_ruta = 'Dinamica' AND p_id_usuario IS NULL THEN
        RAISE EXCEPTION 'Debe indicar el id_usuario visitante para registrar la ruta dinámica "%".', p_nombre_ruta;
    END IF;

    INSERT INTO Objeto_Evaluable DEFAULT VALUES
    RETURNING id_obj_evaluable INTO p_id_obj_evaluable;

    INSERT INTO Ruta (
        cod_estado,
        cod_municipio,
        nombre_ruta,
        duracion_estimada,
        mejor_horario_inicio,
        nivel_dificultad,
        ambito,
        tipo_ruta,
        id_obj_evaluable
    ) VALUES (
        p_cod_estado,
        p_cod_municipio,
        p_nombre_ruta,
        p_duracion_estimada,
        p_mejor_horario_inicio,
        p_nivel_dificultad,
        p_ambito,
        p_tipo_ruta,
        p_id_obj_evaluable
    );

    IF p_tipo_ruta = 'Fija' THEN
        INSERT INTO Ruta_Fija (cod_estado, cod_municipio, nombre_ruta, experto_curador)
        VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, p_experto_curador);
    ELSE
        INSERT INTO Ruta_Dinamica (cod_estado, cod_municipio, nombre_ruta, id_usuario)
        VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, p_id_usuario);

        IF p_modos_preferidos IS NOT NULL THEN
            FOREACH v_cod_modo IN ARRAY p_modos_preferidos LOOP
                INSERT INTO Prefiere_Modo (cod_estado, cod_municipio, nombre_ruta, cod_modo)
                VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, v_cod_modo)
                ON CONFLICT DO NOTHING;
            END LOOP;
        END IF;
    END IF;

    IF p_categorias IS NOT NULL THEN
        FOREACH v_id_cat IN ARRAY p_categorias LOOP
            INSERT INTO Ruta_Categoria (cod_estado, cod_municipio, nombre_ruta, id_categoria)
            VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, v_id_cat)
            ON CONFLICT DO NOTHING;
        END LOOP;
    END IF;
END;
$$;

-- 4. SP_GENERAR_RUTA_ACCESIBLE (Valor Agregado RF-VA-02):
--    Motor de Recomendación Inteligente y Ruteo Inclusivo.
--    Excluye tramos con cierres activos o pendientes no aptas, selecciona
--    paradas acondicionadas con mejor frecuencia y genera una ruta dinámica
--    optimizada secuenciando pasos (Itinerario_Paso), tramos (Recorre_Tramo)
--    y paradas servidas (Sirve_A) dentro de la ventana horaria disponible.
CREATE OR REPLACE PROCEDURE SP_GENERAR_RUTA_ACCESIBLE (
    IN  p_cod_estado              Ruta.cod_estado%TYPE,
    IN  p_cod_municipio           Ruta.cod_municipio%TYPE,
    IN  p_nombre_ruta             Ruta.nombre_ruta%TYPE,
    IN  p_id_usuario              Visitante.id_usuario%TYPE,
    IN  p_ventana_min             INTEGER,
    IN  p_nivel_min_accesibilidad SMALLINT DEFAULT 4,
    IN  p_pendiente_max_pct       NUMERIC DEFAULT 8.00,
    IN  p_hora_inicio             TIME DEFAULT '09:00',
    IN    p_modos_preferidos        VARCHAR[] DEFAULT NULL,
    IN    p_max_hitos               INTEGER DEFAULT 4,
    INOUT p_total_pasos             INTEGER DEFAULT NULL,
    INOUT p_duracion_calculada_min  INTEGER DEFAULT NULL
)
LANGUAGE plpgsql
AS $$
DECLARE
    c_candidatos CURSOR FOR
        SELECT
            h.cod_parroquia,
            h.nombre_hito,
            h.id_punto_itin AS id_punto_hito,
            pt.cod_terminal,
            pt.id_punto_itin AS id_punto_parada,
            pt.cod_modo,
            pt.frecuencia_min,
            pt.nivel_accesibilidad,
            cd.distancia_m,
            tv.cod_via,
            tv.longitud_m
        FROM Hito_Turistico h
        JOIN Cerca_De cd
            ON cd.cod_estado = h.cod_estado
           AND cd.cod_municipio = h.cod_municipio
           AND cd.cod_parroquia = h.cod_parroquia
           AND cd.nombre_hito = h.nombre_hito
        JOIN Parada_Transporte pt
            ON pt.cod_terminal = cd.cod_terminal
        JOIN Adyacente_A ady
            ON ady.cod_terminal = pt.cod_terminal
        JOIN Tramo_Via tv
            ON tv.cod_via = ady.cod_via
        WHERE h.cod_estado = p_cod_estado
          AND h.cod_municipio = p_cod_municipio
          AND h.estado_operativo = 'Disponible'
          AND pt.estado_disponibilidad = 'Activa'
          AND pt.nivel_accesibilidad >= p_nivel_min_accesibilidad
          AND tv.estado_via = 'Operativa'
          AND (p_nivel_min_accesibilidad < 3 OR tv.accesible_mov_reducida = TRUE)
          AND ROUND((ABS(tv.elev_fin - tv.elev_ini) / tv.longitud_m) * 100.0, 2) <= p_pendiente_max_pct
          AND NOT EXISTS (
              SELECT 1
              FROM Adyacente_A ady2
              JOIN Tramo_Via tv2
                  ON tv2.cod_via = ady2.cod_via
              WHERE ady2.cod_terminal = pt.cod_terminal
                AND tv2.estado_via = 'Cierre total'
          )
          AND (
              p_modos_preferidos IS NULL
              OR COALESCE(ARRAY_LENGTH(p_modos_preferidos, 1), 0) = 0
              OR pt.cod_modo = ANY(p_modos_preferidos)
          )
        ORDER BY pt.nivel_accesibilidad DESC, pt.frecuencia_min ASC, cd.distancia_m ASC, h.nombre_hito ASC;
    r_cand RECORD;
    v_id_obj_evaluable Objeto_Evaluable.id_obj_evaluable%TYPE;
    v_nro_paso INTEGER := 0;
    v_acum_min INTEGER := 0;
    v_hitos_agregados INTEGER := 0;
    v_tiempo_parada INTEGER := 0;
    v_tiempo_hito INTEGER := 0;
    v_costo_bloque INTEGER := 0;
    v_hito_ya_incluido BOOLEAN := FALSE;
    v_parada_ultima VARCHAR(30) := NULL;
    v_hitos_usados TEXT[] := ARRAY[]::TEXT[];
    v_dificultad Ruta.nivel_dificultad%TYPE;
BEGIN
    IF p_ventana_min IS NULL OR p_ventana_min < 20 THEN
        RAISE EXCEPTION 'RF-VA-02: La ventana horaria disponible debe ser de al menos 20 minutos.';
    END IF;
    IF p_nivel_min_accesibilidad IS NULL OR p_nivel_min_accesibilidad < 0 OR p_nivel_min_accesibilidad > 5 THEN
        RAISE EXCEPTION 'RF-VA-02: El nivel mínimo de accesibilidad debe estar entre 0 y 5.';
    END IF;
    IF p_pendiente_max_pct IS NULL OR p_pendiente_max_pct <= 0 THEN
        RAISE EXCEPTION 'RF-VA-02: La pendiente máxima permitida debe ser mayor a 0.';
    END IF;
    IF p_max_hitos IS NULL OR p_max_hitos < 1 THEN
        RAISE EXCEPTION 'RF-VA-02: El máximo de hitos debe ser al menos 1.';
    END IF;

    IF p_pendiente_max_pct <= 5.00 THEN
        v_dificultad := 'Baja';
    ELSIF p_pendiente_max_pct <= 8.00 THEN
        v_dificultad := 'Media';
    ELSE
        v_dificultad := 'Alta';
    END IF;

    CALL SP_REGISTRAR_RUTA_COMPLETA(
        p_cod_estado,
        p_cod_municipio,
        p_nombre_ruta,
        p_ventana_min,
        p_hora_inicio,
        v_dificultad,
        'Urbana',
        'Dinamica',
        NULL,
        p_id_usuario,
        NULL,
        p_modos_preferidos,
        v_id_obj_evaluable
    );

    OPEN c_candidatos;
    LOOP
        FETCH c_candidatos INTO r_cand;
        EXIT WHEN NOT FOUND;
        EXIT WHEN v_hitos_agregados >= p_max_hitos;

        v_hito_ya_incluido := (r_cand.cod_parroquia || '|' || r_cand.nombre_hito) = ANY(v_hitos_usados);
        IF v_hito_ya_incluido THEN
            CONTINUE;
        END IF;

        IF v_nro_paso = 0 THEN
            v_tiempo_parada := 0;
        ELSE
            v_tiempo_parada := GREATEST(5, r_cand.frecuencia_min);
        END IF;
        v_tiempo_hito := GREATEST(15, CEIL(r_cand.distancia_m / 60.0)::INTEGER + 15);

        IF v_parada_ultima IS DISTINCT FROM r_cand.cod_terminal THEN
            v_costo_bloque := v_tiempo_parada + v_tiempo_hito;
        ELSE
            v_costo_bloque := v_tiempo_hito;
        END IF;

        IF v_acum_min + v_costo_bloque > p_ventana_min THEN
            CONTINUE;
        END IF;

        IF v_parada_ultima IS DISTINCT FROM r_cand.cod_terminal THEN
            v_nro_paso := v_nro_paso + 1;
            INSERT INTO Itinerario_Paso (
                cod_estado,
                cod_municipio,
                nombre_ruta,
                nro_paso,
                tiempo_desde_anterior_min,
                id_punto_itin
            ) VALUES (
                p_cod_estado,
                p_cod_municipio,
                p_nombre_ruta,
                v_nro_paso,
                v_tiempo_parada,
                r_cand.id_punto_parada
            );

            INSERT INTO Sirve_A (cod_estado, cod_municipio, nombre_ruta, cod_terminal)
            VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, r_cand.cod_terminal)
            ON CONFLICT DO NOTHING;

            INSERT INTO Prefiere_Modo (cod_estado, cod_municipio, nombre_ruta, cod_modo)
            VALUES (p_cod_estado, p_cod_municipio, p_nombre_ruta, r_cand.cod_modo)
            ON CONFLICT DO NOTHING;

            v_acum_min := v_acum_min + v_tiempo_parada;
            v_parada_ultima := r_cand.cod_terminal;
        END IF;

        v_nro_paso := v_nro_paso + 1;
        INSERT INTO Itinerario_Paso (
            cod_estado,
            cod_municipio,
            nombre_ruta,
            nro_paso,
            tiempo_desde_anterior_min,
            id_punto_itin
        ) VALUES (
            p_cod_estado,
            p_cod_municipio,
            p_nombre_ruta,
            v_nro_paso,
            v_tiempo_hito,
            r_cand.id_punto_hito
        );

        INSERT INTO Recorre_Tramo (
            cod_estado,
            cod_municipio,
            nombre_ruta,
            nro_paso,
            cod_via,
            orden_tramo
        ) VALUES (
            p_cod_estado,
            p_cod_municipio,
            p_nombre_ruta,
            v_nro_paso,
            r_cand.cod_via,
            1
        ) ON CONFLICT DO NOTHING;

        INSERT INTO Ruta_Categoria (cod_estado, cod_municipio, nombre_ruta, id_categoria)
        SELECT p_cod_estado, p_cod_municipio, p_nombre_ruta, hc.id_categoria
        FROM Hito_Categoria hc
        WHERE hc.cod_estado = p_cod_estado
          AND hc.cod_municipio = p_cod_municipio
          AND hc.cod_parroquia = r_cand.cod_parroquia
          AND hc.nombre_hito = r_cand.nombre_hito
        ON CONFLICT DO NOTHING;

        v_acum_min := v_acum_min + v_tiempo_hito;
        v_hitos_agregados := v_hitos_agregados + 1;
        v_hitos_usados := ARRAY_APPEND(v_hitos_usados, r_cand.cod_parroquia || '|' || r_cand.nombre_hito);
    END LOOP;
    CLOSE c_candidatos;

    IF v_nro_paso = 0 THEN
        RAISE EXCEPTION 'RF-VA-02: No se encontraron paradas y tramos accesibles disponibles en %/% bajo los criterios indicados.',
            p_cod_estado, p_cod_municipio;
    END IF;

    UPDATE Ruta
    SET duracion_estimada = GREATEST(1, v_acum_min)
    WHERE cod_estado = p_cod_estado
      AND cod_municipio = p_cod_municipio
      AND nombre_ruta = p_nombre_ruta;

    p_total_pasos := v_nro_paso;
    p_duracion_calculada_min := GREATEST(1, v_acum_min);
END;
$$;

-- ============================================================================
-- SECCIÓN D: PRIVILEGIOS DE EJECUCIÓN SOBRE RUTINAS M2
-- ============================================================================

GRANT EXECUTE ON FUNCTION FN_DESNIVEL_TRAMO(VARCHAR)
    TO rol_admin_rutas, rol_ente_publico, rol_visitante, rol_guia, rol_comercio, rol_reportes;

GRANT EXECUTE ON FUNCTION FN_TIEMPO_ACUMULADO_PASO(VARCHAR, VARCHAR, VARCHAR, INTEGER)
    TO rol_admin_rutas, rol_ente_publico, rol_visitante, rol_guia, rol_comercio, rol_reportes;

GRANT EXECUTE ON FUNCTION FN_PARADAS_TRANSBORDO_5KM(VARCHAR, VARCHAR, VARCHAR, VARCHAR, NUMERIC)
    TO rol_admin_rutas, rol_ente_publico, rol_visitante, rol_guia, rol_comercio, rol_reportes;

GRANT EXECUTE ON FUNCTION FN_RUTA_ACCESIBLE_UNIVERSAL(VARCHAR, VARCHAR, NUMERIC, SMALLINT)
    TO rol_admin_rutas, rol_ente_publico, rol_visitante, rol_guia, rol_comercio, rol_reportes;

GRANT EXECUTE ON PROCEDURE SP_REGISTRAR_TRAMO_VIA_COMPLETO(
    VARCHAR, VARCHAR, VARCHAR, NUMERIC, VARCHAR, BOOLEAN,
    NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC, NUMERIC,
    VARCHAR[], VARCHAR[], INTEGER
) TO rol_admin_rutas, rol_ente_publico;

GRANT EXECUTE ON PROCEDURE SP_REGISTRAR_PARADA_COMPLETA(
    VARCHAR, VARCHAR, VARCHAR, NUMERIC, SMALLINT, TIME, TIME,
    VARCHAR, INTEGER, INTEGER, NUMERIC, NUMERIC, NUMERIC,
    BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN, BOOLEAN,
    VARCHAR[]
) TO rol_admin_rutas, rol_ente_publico;

GRANT EXECUTE ON PROCEDURE SP_REGISTRAR_RUTA_COMPLETA(
    VARCHAR, VARCHAR, VARCHAR, INTEGER, TIME, VARCHAR, VARCHAR, VARCHAR,
    VARCHAR, INTEGER, INTEGER[], VARCHAR[], INTEGER
) TO rol_admin_rutas, rol_ente_publico, rol_visitante;

GRANT EXECUTE ON PROCEDURE SP_GENERAR_RUTA_ACCESIBLE(
    VARCHAR, VARCHAR, VARCHAR, INTEGER, INTEGER, SMALLINT, NUMERIC, TIME, VARCHAR[], INTEGER, INTEGER, INTEGER
) TO rol_admin_rutas, rol_ente_publico, rol_visitante;
