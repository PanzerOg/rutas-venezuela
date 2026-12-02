-- ============================================================================
-- Archivo: 04_seeds/03_m2_seeds.sql
-- Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
-- Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
-- Descripción: Carga inicial realista de la red vial venezolana, paradas de
--              transporte (Metro de Caracas, Trolebús Mérida, TransMaracaibo,
--              Teleférico Mukumbarí), rutas fijas y dinámicas (con homonimia
--              "Ruta del Cacao" en distintos municipios), itinerarios paso a
--              paso e historiales de recorrido. Usa procedimientos almacenados
--              para generar IDs de categorías U sin colisionar con M1 (1..18).
-- ============================================================================

BEGIN;

-- 1. CONDICIONES DE TERRENO (6 condiciones realistas)
INSERT INTO Condicion_Terreno (cod_condicion, descripcion) VALUES
('PAV_LISO', 'Pavimentado liso con rampas tactiles'),
('PAV_ADOQ', 'Pavimentado adoquinado colonial'),
('PAV_ASF',  'Asfalto pavimentado urbano'),
('EMP_COL',  'Empedrado historico irregular'),
('TIE_COM',  'Tierra compactada de sendero'),
('ESC_PIE',  'Escalinata de piedra sin rampa');

-- 2. MODOS DE TRANSPORTE (6 modos reales venezolanos)
INSERT INTO Modo_Transporte (cod_modo, nombre_modo) VALUES
('MET', 'Metro / Subterraneo'),
('BRT', 'Autobus de Transito Rapido (BRT)'),
('BUS', 'Autobus Urbano / Transbordo'),
('TEL', 'Teleferico / Sistema por Cable'),
('BIC', 'Ciclovia / Bicicleta'),
('PEA', 'Peatonal');

-- 3. TRAMOS VIALES, PARADAS, RUTAS, ITINERARIOS E HISTORIALES
--    Bloque procedimental que invoca los SPs de M2 para respetar integridad y
--    asignar claves sustitutas de Punto_Itinerario, Elemento_Afectable y
--    Objeto_Evaluable mediante IDENTITY (sin colisionar con los IDs 1..18 de M1).
DO $$
DECLARE
    v_vis_1 Visitante.id_usuario%TYPE;
    v_vis_2 Visitante.id_usuario%TYPE;
    v_vis_3 Visitante.id_usuario%TYPE;
    v_id_afec Elemento_Afectable.id_elem_afectable%TYPE;
    v_id_oe Objeto_Evaluable.id_obj_evaluable%TYPE;
    v_pit_cap Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_bca Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_pan Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_bar Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_cha Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_mer Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_tel Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_mar Punto_Itinerario.id_punto_itin%TYPE;
    v_pit_bnt Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_casa Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_plaza_ccs Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_panteon Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_ttc Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_macc Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_chacao Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_plaza_mer Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_mercado_mer Punto_Itinerario.id_punto_itin%TYPE;
    v_hito_castillo_suc Punto_Itinerario.id_punto_itin%TYPE;
    v_rec_1 Historial_Recorrido.id_recorrido%TYPE;
    v_rec_2 Historial_Recorrido.id_recorrido%TYPE;
    v_rec_3 Historial_Recorrido.id_recorrido%TYPE;
BEGIN
    -- Obtener visitantes sembrados por M3 (compatible con 02_m3_actores_seeds.sql)
    SELECT v.id_usuario INTO v_vis_1 FROM Visitante v ORDER BY v.id_usuario ASC LIMIT 1 OFFSET 0;
    SELECT v.id_usuario INTO v_vis_2 FROM Visitante v ORDER BY v.id_usuario ASC LIMIT 1 OFFSET 1;
    SELECT v.id_usuario INTO v_vis_3 FROM Visitante v ORDER BY v.id_usuario ASC LIMIT 1 OFFSET 2;

    IF v_vis_1 IS NULL THEN
        RAISE EXCEPTION '03_m2_seeds.sql requiere al menos un Visitante cargado por M3.';
    END IF;
    v_vis_2 := COALESCE(v_vis_2, v_vis_1);
    v_vis_3 := COALESCE(v_vis_3, v_vis_1);

    -- Recuperar id_punto_itin reales de los hitos de M1 (sin asumir constantes mágicas)
    SELECT h.id_punto_itin INTO v_hito_casa FROM Hito_Turistico h
        WHERE h.cod_estado = 'DC' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'CAT' AND h.nombre_hito = 'Casa Natal del Libertador';
    SELECT h.id_punto_itin INTO v_hito_plaza_ccs FROM Hito_Turistico h
        WHERE h.cod_estado = 'DC' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'CAT' AND h.nombre_hito = 'Plaza Bolivar';
    SELECT h.id_punto_itin INTO v_hito_panteon FROM Hito_Turistico h
        WHERE h.cod_estado = 'DC' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'ALT' AND h.nombre_hito = 'Panteon Nacional';
    SELECT h.id_punto_itin INTO v_hito_ttc FROM Hito_Turistico h
        WHERE h.cod_estado = 'DC' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'SAG' AND h.nombre_hito = 'Teatro Teresa Carreno';
    SELECT h.id_punto_itin INTO v_hito_macc FROM Hito_Turistico h
        WHERE h.cod_estado = 'DC' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'SAG' AND h.nombre_hito = 'Museo de Arte Contemporaneo de Caracas';
    SELECT h.id_punto_itin INTO v_hito_chacao FROM Hito_Turistico h
        WHERE h.cod_estado = 'MI' AND h.cod_municipio = 'CHA' AND h.cod_parroquia = 'CHA' AND h.nombre_hito = 'Centro Cultural Chacao';
    SELECT h.id_punto_itin INTO v_hito_plaza_mer FROM Hito_Turistico h
        WHERE h.cod_estado = 'ME' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'ELL' AND h.nombre_hito = 'Plaza Bolivar';
    SELECT h.id_punto_itin INTO v_hito_mercado_mer FROM Hito_Turistico h
        WHERE h.cod_estado = 'ME' AND h.cod_municipio = 'LIB' AND h.cod_parroquia = 'MLL' AND h.nombre_hito = 'Mercado Principal de Merida';
    SELECT h.id_punto_itin INTO v_hito_castillo_suc FROM Hito_Turistico h
        WHERE h.cod_estado = 'SU' AND h.cod_municipio = 'SUC' AND h.cod_parroquia = 'SIN' AND h.nombre_hito = 'Castillo San Antonio de la Eminencia';

    -- 3.1. TRAMOS VIALES (12 tramos cubriendo pavimentados/no pavimentados, pendientes suaves y >8%, Operativa/Restringida/Cierre total)
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-UNI', 'Av. Universidad - Casco Historico', 'Avenida', 320.00, 'Operativa', TRUE,
        10.505900, -66.915800, 898.00, 10.506380, -66.914200, 902.50,
        ARRAY['PAV_LISO', 'PAV_ASF'], ARRAY['MET', 'BUS', 'PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-BUL', 'Bulevar Panteon - Eje Patrimonial', 'Bulevar', 450.00, 'Operativa', TRUE,
        10.506500, -66.914500, 902.50, 10.511780, -66.911450, 922.40,
        ARRAY['PAV_LISO'], ARRAY['PEA', 'BIC'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-PAR', 'Av. Bolivar - Eje Museos Parque Central', 'Avenida', 500.00, 'Operativa', TRUE,
        10.499820, -66.898110, 886.00, 10.498120, -66.900150, 882.00,
        ARRAY['PAV_ASF', 'PAV_LISO'], ARRAY['MET', 'BRT', 'BUS', 'PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-PRO', 'Paseo Monumental Los Proceres', 'Bulevar', 600.00, 'Operativa', TRUE,
        10.478500, -66.901800, 875.00, 10.481000, -66.900600, 878.00,
        ARRAY['PAV_LISO'], ARRAY['PEA', 'BIC', 'BUS'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-CIE', 'Av. Baralt Norte (Mantenimiento Mayor)', 'Avenida', 280.00, 'Cierre total', FALSE,
        10.507800, -66.917800, 905.00, 10.510100, -66.917200, 918.00,
        ARRAY['PAV_ASF'], ARRAY['BUS'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CCS-ESC', 'Escalinata Historica El Calvario', 'Escalinata', 140.00, 'Operativa', FALSE,
        10.505500, -66.919200, 902.00, 10.506400, -66.920100, 924.00,
        ARRAY['ESC_PIE'], ARRAY['PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-CHA-FCO', 'Av. Francisco de Miranda - Chacao', 'Avenida', 420.00, 'Operativa', TRUE,
        10.492600, -66.855500, 896.00, 10.493600, -66.852800, 899.00,
        ARRAY['PAV_LISO', 'PAV_ASF'], ARRAY['MET', 'BUS', 'PEA', 'BIC'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-PET-COL', 'Calle Real Colonial de Petare', 'Calle', 250.00, 'Restringida', FALSE,
        10.477600, -66.808500, 840.00, 10.478900, -66.807000, 865.00,
        ARRAY['EMP_COL'], ARRAY['PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-MER-TRO', 'Corredor Trolebus Av. Las Americas', 'Avenida', 650.00, 'Operativa', TRUE,
        8.587210, -71.158300, 1595.00, 8.597780, -71.144610, 1630.00,
        ARRAY['PAV_ASF'], ARRAY['BRT', 'BUS', 'PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-MAR-CAR', 'Corredor Patrimonial Calle Carabobo', 'Camineria', 380.00, 'Operativa', TRUE,
        10.643300, -71.609600, 11.00, 10.645100, -71.607800, 12.50,
        ARRAY['PAV_ADOQ'], ARRAY['PEA', 'BIC'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-SUC-CAS', 'Sendero Cerro Pan de Azucar - Cumana', 'Sendero', 300.00, 'Operativa', FALSE,
        10.463100, -64.175000, 35.00, 10.464820, -64.173150, 74.00,
        ARRAY['TIE_COM'], ARRAY['PEA'], v_id_afec
    );
    CALL SP_REGISTRAR_TRAMO_VIA_COMPLETO(
        'VIA-BAR-CAC', 'Camino Cacaotero de Barinitas', 'Camineria', 850.00, 'Operativa', TRUE,
        8.761000, -70.414000, 490.00, 8.765200, -70.409500, 510.00,
        ARRAY['PAV_ASF'], ARRAY['BUS', 'PEA', 'BIC'], v_id_afec
    );

    -- 3.2. PARADAS DE TRANSPORTE (9 paradas reales con cod_modo y Adyacente_A obligatorio)
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'MET-CCS-CAP', 'Estacion Capitolio (Metro de Caracas)', 'MET', 10.00, 5::SMALLINT,
        '05:30', '23:00', 'Activa', 4, 600,
        10.505950, -66.915400, 899.00,
        TRUE, TRUE, TRUE, TRUE, TRUE, FALSE,
        ARRAY['VIA-CCS-UNI'], v_pit_cap
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'MET-CCS-BCA', 'Estacion Bellas Artes (Metro de Caracas)', 'MET', 10.00, 5::SMALLINT,
        '05:30', '23:00', 'Activa', 5, 550,
        10.499400, -66.898900, 884.00,
        TRUE, TRUE, TRUE, TRUE, TRUE, TRUE,
        ARRAY['VIA-CCS-PAR'], v_pit_bca
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'BUS-CCS-PAN', 'Parada Bulevar Panteon', 'BUS', 15.00, 4::SMALLINT,
        '06:00', '21:00', 'Activa', 8, 120,
        10.511200, -66.911900, 920.00,
        TRUE, TRUE, FALSE, TRUE, FALSE, FALSE,
        ARRAY['VIA-CCS-BUL'], v_pit_pan
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'BUS-CCS-BAR', 'Parada Av. Baralt Norte', 'BUS', 15.00, 2::SMALLINT,
        '06:00', '20:00', 'En mantenimiento', 12, 90,
        10.508200, -66.917500, 908.00,
        FALSE, FALSE, FALSE, FALSE, FALSE, FALSE,
        ARRAY['VIA-CCS-CIE'], v_pit_bar
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'MET-CHA-ALT', 'Estacion Chacao (Metro de Caracas)', 'MET', 10.00, 5::SMALLINT,
        '05:30', '23:00', 'Activa', 4, 580,
        10.492800, -66.854200, 897.00,
        TRUE, TRUE, TRUE, TRUE, TRUE, TRUE,
        ARRAY['VIA-CHA-FCO'], v_pit_cha
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'BRT-MER-CTR', 'Estacion Trolebus Merida Centro', 'BRT', 12.00, 5::SMALLINT,
        '06:00', '22:00', 'Activa', 6, 240,
        8.596800, -71.145200, 1628.00,
        TRUE, TRUE, TRUE, TRUE, TRUE, TRUE,
        ARRAY['VIA-MER-TRO'], v_pit_mer
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'TEL-MER-MUK', 'Estacion Base Teleferico Mukumbari', 'TEL', 120.00, 4::SMALLINT,
        '08:00', '17:00', 'Activa', 15, 180,
        8.595500, -71.141200, 1615.00,
        TRUE, TRUE, TRUE, TRUE, TRUE, FALSE,
        ARRAY['VIA-MER-TRO'], v_pit_tel
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'BRT-MZ-01', 'Est. Maracaibo Centro (TransMaracaibo)', 'BRT', 15.00, 4::SMALLINT,
        '06:00', '21:30', 'Activa', 7, 120,
        10.643500, -71.609400, 11.50,
        TRUE, TRUE, TRUE, TRUE, TRUE, FALSE,
        ARRAY['VIA-MAR-CAR'], v_pit_mar
    );
    CALL SP_REGISTRAR_PARADA_COMPLETA(
        'BUS-BAR-CAC', 'Terminal Turistico Barinitas', 'BUS', 20.00, 4::SMALLINT,
        '06:00', '19:00', 'Activa', 20, 100,
        8.762000, -70.412000, 500.00,
        TRUE, TRUE, TRUE, FALSE, FALSE, TRUE,
        ARRAY['VIA-BAR-CAC'], v_pit_bnt
    );

    -- 3.3. PROXIMIDAD PARADA <-> HITO (Cerca_De)
    INSERT INTO Cerca_De (cod_terminal, cod_estado, cod_municipio, cod_parroquia, nombre_hito, distancia_m) VALUES
    ('MET-CCS-CAP', 'DC', 'LIB', 'CAT', 'Casa Natal del Libertador', 120.00),
    ('MET-CCS-CAP', 'DC', 'LIB', 'CAT', 'Plaza Bolivar', 140.00),
    ('BUS-CCS-PAN', 'DC', 'LIB', 'ALT', 'Panteon Nacional', 95.00),
    ('MET-CCS-BCA', 'DC', 'LIB', 'SAG', 'Teatro Teresa Carreno', 110.00),
    ('MET-CCS-BCA', 'DC', 'LIB', 'SAG', 'Museo de Arte Contemporaneo de Caracas', 190.00),
    ('MET-CHA-ALT', 'MI', 'CHA', 'CHA', 'Centro Cultural Chacao', 130.00),
    ('BRT-MER-CTR', 'ME', 'LIB', 'ELL', 'Plaza Bolivar', 160.00),
    ('BRT-MER-CTR', 'ME', 'LIB', 'MLL', 'Mercado Principal de Merida', 850.00),
    ('BRT-MZ-01',   'ZU', 'MAR', 'SLU', 'Calle Carabobo', 140.00);

    -- 3.4. RUTAS FIJAS Y DINÁMICAS (7 rutas, incluyendo homonimia "Ruta del Cacao" en SU/SUC, BA/BOL y MI/CHA)
    -- Ruta 1 (Fija - 100% Accesible Universal en Caracas)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'DC', 'LIB', 'Circuito Casco Historico Inclusivo', 75, '09:00', 'Baja', 'Urbana', 'Fija',
        'Dra. Elena Vasquez', NULL, ARRAY[1, 3, 7], NULL, v_id_oe
    );
    INSERT INTO Sirve_A VALUES
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 'MET-CCS-CAP'),
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 'BUS-CCS-PAN');
    INSERT INTO Itinerario_Paso VALUES
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 1, 0,  v_pit_cap),
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 2, 10, v_hito_casa),
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 3, 15, v_hito_plaza_ccs),
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 4, 20, v_hito_panteon);
    INSERT INTO Recorre_Tramo VALUES
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 2, 'VIA-CCS-UNI', 1),
    ('DC', 'LIB', 'Circuito Casco Historico Inclusivo', 4, 'VIA-CCS-BUL', 1);

    -- Ruta 2 (Fija - 100% Accesible Universal en Mérida)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 90, '08:30', 'Baja', 'Urbana', 'Fija',
        'Arq. Carlos Dugarte', NULL, ARRAY[1, 3, 5], NULL, v_id_oe
    );
    INSERT INTO Sirve_A VALUES
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 'BRT-MER-CTR'),
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 'TEL-MER-MUK');
    INSERT INTO Itinerario_Paso VALUES
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 1, 0,  v_pit_mer),
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 2, 12, v_hito_plaza_mer),
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 3, 25, v_hito_mercado_mer);
    INSERT INTO Recorre_Tramo VALUES
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 2, 'VIA-MER-TRO', 1),
    ('ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', 3, 'VIA-MER-TRO', 1);

    -- Ruta 3 (Fija - NO accesible por escalinata >15% pendiente; prueba de contraste en Consulta de Movilidad)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'DC', 'LIB', 'Travesia Mirador El Calvario', 65, '07:30', 'Alta', 'Urbana', 'Fija',
        'Prof. Ramon Rivas', NULL, ARRAY[1, 3], NULL, v_id_oe
    );
    INSERT INTO Itinerario_Paso VALUES
    ('DC', 'LIB', 'Travesia Mirador El Calvario', 1, 0,  v_hito_plaza_ccs),
    ('DC', 'LIB', 'Travesia Mirador El Calvario', 2, 30, v_hito_panteon);
    INSERT INTO Recorre_Tramo VALUES
    ('DC', 'LIB', 'Travesia Mirador El Calvario', 2, 'VIA-CCS-ESC', 1);

    -- Ruta 4 (Fija - Homonimia #1: "Ruta del Cacao" en Sucre; sendero de tierra 13%)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'SU', 'SUC', 'Ruta del Cacao', 120, '08:00', 'Media', 'Mixta', 'Fija',
        'Ing. Carmen Salazar', NULL, ARRAY[1, 8], NULL, v_id_oe
    );
    INSERT INTO Itinerario_Paso VALUES
    ('SU', 'SUC', 'Ruta del Cacao', 1, 0, v_hito_castillo_suc);
    INSERT INTO Recorre_Tramo VALUES
    ('SU', 'SUC', 'Ruta del Cacao', 1, 'VIA-SUC-CAS', 1);

    -- Ruta 5 (Fija - Homonimia #2: "Ruta del Cacao" en Barinas; pavimentada y accesible)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'BA', 'BOL', 'Ruta del Cacao', 110, '08:30', 'Baja', 'Rural', 'Fija',
        'Lcda. Beatriz Quintero', NULL, ARRAY[4, 5], NULL, v_id_oe
    );
    INSERT INTO Sirve_A VALUES
    ('BA', 'BOL', 'Ruta del Cacao', 'BUS-BAR-CAC');
    INSERT INTO Itinerario_Paso VALUES
    ('BA', 'BOL', 'Ruta del Cacao', 1, 0, v_pit_bnt);
    INSERT INTO Recorre_Tramo VALUES
    ('BA', 'BOL', 'Ruta del Cacao', 1, 'VIA-BAR-CAC', 1);

    -- Ruta 6 (Dinámica - Homonimia #3: "Ruta del Cacao" en Miranda/Chacao)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'MI', 'CHA', 'Ruta del Cacao', 55, '10:30', 'Baja', 'Urbana', 'Dinamica',
        NULL, v_vis_1, ARRAY[2, 6], ARRAY['MET', 'PEA'], v_id_oe
    );
    INSERT INTO Sirve_A VALUES
    ('MI', 'CHA', 'Ruta del Cacao', 'MET-CHA-ALT');
    INSERT INTO Itinerario_Paso VALUES
    ('MI', 'CHA', 'Ruta del Cacao', 1, 0,  v_pit_cha),
    ('MI', 'CHA', 'Ruta del Cacao', 2, 15, v_hito_chacao);
    INSERT INTO Recorre_Tramo VALUES
    ('MI', 'CHA', 'Ruta del Cacao', 2, 'VIA-CHA-FCO', 1);

    -- Ruta 7 (Dinámica - Tarde de Museos Caracas)
    CALL SP_REGISTRAR_RUTA_COMPLETA(
        'DC', 'LIB', 'Mi Tarde de Museos Caracas', 80, '14:00', 'Baja', 'Urbana', 'Dinamica',
        NULL, v_vis_2, ARRAY[2, 6], ARRAY['MET', 'BRT'], v_id_oe
    );
    INSERT INTO Sirve_A VALUES
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 'MET-CCS-BCA');
    INSERT INTO Itinerario_Paso VALUES
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 1, 0,  v_pit_bca),
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 2, 10, v_hito_ttc),
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 3, 18, v_hito_macc);
    INSERT INTO Recorre_Tramo VALUES
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 2, 'VIA-CCS-PAR', 1),
    ('DC', 'LIB', 'Mi Tarde de Museos Caracas', 3, 'VIA-CCS-PAR', 1);

    -- 3.5. HISTORIALES DE RECORRIDO Y PASOS (2 completados + 1 en curso con fecha_hora_fin NULL)
    INSERT INTO Historial_Recorrido (
        fecha_hora_inicio, fecha_hora_fin, completado,
        cod_estado, cod_municipio, nombre_ruta, id_usuario
    ) VALUES (
        '2026-11-28 09:00:00', '2026-11-28 10:15:00', TRUE,
        'DC', 'LIB', 'Circuito Casco Historico Inclusivo', v_vis_1
    ) RETURNING id_recorrido INTO v_rec_1;

    INSERT INTO Historial_Paso (id_recorrido, nro_paso, fecha_hora_llegada, id_punto_itin) VALUES
    (v_rec_1, 1, '2026-11-28 09:00:00', v_pit_cap),
    (v_rec_1, 2, '2026-11-28 09:12:00', v_hito_casa),
    (v_rec_1, 3, '2026-11-28 09:35:00', v_hito_plaza_ccs),
    (v_rec_1, 4, '2026-11-28 10:15:00', v_hito_panteon);

    INSERT INTO Historial_Recorrido (
        fecha_hora_inicio, fecha_hora_fin, completado,
        cod_estado, cod_municipio, nombre_ruta, id_usuario
    ) VALUES (
        '2026-11-29 08:30:00', '2026-11-29 09:50:00', TRUE,
        'ME', 'LIB', 'Corredor Patrimonial Trolebus Merida', v_vis_2
    ) RETURNING id_recorrido INTO v_rec_2;

    INSERT INTO Historial_Paso (id_recorrido, nro_paso, fecha_hora_llegada, id_punto_itin) VALUES
    (v_rec_2, 1, '2026-11-29 08:30:00', v_pit_mer),
    (v_rec_2, 2, '2026-11-29 08:48:00', v_hito_plaza_mer),
    (v_rec_2, 3, '2026-11-29 09:50:00', v_hito_mercado_mer);

    INSERT INTO Historial_Recorrido (
        fecha_hora_inicio, fecha_hora_fin, completado,
        cod_estado, cod_municipio, nombre_ruta, id_usuario
    ) VALUES (
        '2026-12-01 14:05:00', NULL, FALSE,
        'DC', 'LIB', 'Mi Tarde de Museos Caracas', v_vis_3
    ) RETURNING id_recorrido INTO v_rec_3;

    INSERT INTO Historial_Paso (id_recorrido, nro_paso, fecha_hora_llegada, id_punto_itin) VALUES
    (v_rec_3, 1, '2026-12-01 14:05:00', v_pit_bca),
    (v_rec_3, 2, '2026-12-01 14:18:00', v_hito_ttc);
END;
$$;

-- 4. SINCRONIZACIÓN DE SECUENCIAS DE IDENTIDAD (sin subconsultas en SELECT)
SELECT setval(pg_get_serial_sequence('punto_itinerario', 'id_punto_itin'), COALESCE(MAX(id_punto_itin), 1)) FROM Punto_Itinerario;
SELECT setval(pg_get_serial_sequence('elemento_afectable', 'id_elem_afectable'), COALESCE(MAX(id_elem_afectable), 1)) FROM Elemento_Afectable;
SELECT setval(pg_get_serial_sequence('objeto_evaluable', 'id_obj_evaluable'), COALESCE(MAX(id_obj_evaluable), 1)) FROM Objeto_Evaluable;
SELECT setval(pg_get_serial_sequence('historial_recorrido', 'id_recorrido'), COALESCE(MAX(id_recorrido), 1)) FROM Historial_Recorrido;

COMMIT;
