-- ============================================================================
-- Archivo: 04_m2_infraestructura_rutas.sql
-- Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
-- Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
-- Descripción: Creación de las 18 tablas del Módulo 2 con tipos primitivos
--              estándar (sin extensiones espaciales), exclusión física de los
--              4 atributos derivados (desnivel_m, pendiente_pct,
--              tiempo_acumulado_min, duracion_real) y nomenclatura estricta de
--              constraints de cátedra (PK_, AK_, FK_, DOM_, EXP_).
-- ============================================================================

-- 1. TRAMO_VIA
--    (Excluye atributos derivados desnivel_m y pendiente_pct; hereda de Elemento_Afectable)
CREATE TABLE Tramo_Via (
    cod_via                VARCHAR(30)   NOT NULL,
    nombre_via             VARCHAR(150)  NOT NULL,
    tipo_via               VARCHAR(20)   NOT NULL,
    longitud_m             NUMERIC(10,2) NOT NULL,
    estado_via             VARCHAR(20)   NOT NULL,
    accesible_mov_reducida BOOLEAN       NOT NULL,
    lat_ini                NUMERIC(9,6)  NOT NULL,
    lon_ini                NUMERIC(9,6)  NOT NULL,
    elev_ini               NUMERIC(8,2)  NOT NULL,
    lat_fin                NUMERIC(9,6)  NOT NULL,
    lon_fin                NUMERIC(9,6)  NOT NULL,
    elev_fin               NUMERIC(8,2)  NOT NULL,
    id_elem_afectable      INTEGER       NOT NULL,
    CONSTRAINT PK_TRAMO_VIA PRIMARY KEY (cod_via),
    CONSTRAINT AK_TRAMO_VIA_ELEM_AFEC UNIQUE (id_elem_afectable),
    CONSTRAINT FK_TRAMO_VIA_ELEM_AFEC FOREIGN KEY (id_elem_afectable)
        REFERENCES Elemento_Afectable (id_elem_afectable)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_TRAMO_VIA__COD_VIA CHECK (TRIM(cod_via) <> ''),
    CONSTRAINT DOM_TRAMO_VIA__NOMBRE_VIA CHECK (TRIM(nombre_via) <> ''),
    CONSTRAINT DOM_TRAMO_VIA__TIPO CHECK (
        tipo_via IN ('Calle', 'Avenida', 'Bulevar', 'Camineria', 'Sendero', 'Puente', 'Escalinata')
    ),
    CONSTRAINT DOM_TRAMO_VIA__ESTADO CHECK (
        estado_via IN ('Operativa', 'Restringida', 'Cierre total')
    ),
    CONSTRAINT DOM_TRAMO_VIA__LONGITUD CHECK (longitud_m > 0),
    CONSTRAINT DOM_TRAMO_VIA__LAT_INI CHECK (lat_ini BETWEEN -90 AND 90),
    CONSTRAINT DOM_TRAMO_VIA__LON_INI CHECK (lon_ini BETWEEN -180 AND 180),
    CONSTRAINT DOM_TRAMO_VIA__ELEV_INI CHECK (elev_ini >= 0),
    CONSTRAINT DOM_TRAMO_VIA__LAT_FIN CHECK (lat_fin BETWEEN -90 AND 90),
    CONSTRAINT DOM_TRAMO_VIA__LON_FIN CHECK (lon_fin BETWEEN -180 AND 180),
    CONSTRAINT DOM_TRAMO_VIA__ELEV_FIN CHECK (elev_fin >= 0)
);

-- 2. CONDICION_TERRENO
CREATE TABLE Condicion_Terreno (
    cod_condicion VARCHAR(20)  NOT NULL,
    descripcion   VARCHAR(120) NOT NULL,
    CONSTRAINT PK_CONDICION_TERRENO PRIMARY KEY (cod_condicion),
    CONSTRAINT AK_CONDICION_TERRENO_DESC UNIQUE (descripcion),
    CONSTRAINT DOM_CONDICION_TERRENO__COD_CONDICION CHECK (TRIM(cod_condicion) <> ''),
    CONSTRAINT DOM_CONDICION_TERRENO__DESCRIPCION CHECK (TRIM(descripcion) <> '')
);

-- 3. TRAMO_CONDICION (interrelación M:N entre Tramo_Via y Condicion_Terreno)
CREATE TABLE Tramo_Condicion (
    cod_via       VARCHAR(30) NOT NULL,
    cod_condicion VARCHAR(20) NOT NULL,
    CONSTRAINT PK_TRAMO_CONDICION PRIMARY KEY (cod_via, cod_condicion),
    CONSTRAINT FK_TRAMO_CONDICION_VIA FOREIGN KEY (cod_via)
        REFERENCES Tramo_Via (cod_via)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_TRAMO_CONDICION_COND FOREIGN KEY (cod_condicion)
        REFERENCES Condicion_Terreno (cod_condicion)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 4. MODO_TRANSPORTE
CREATE TABLE Modo_Transporte (
    cod_modo    VARCHAR(20) NOT NULL,
    nombre_modo VARCHAR(80) NOT NULL,
    CONSTRAINT PK_MODO_TRANSPORTE PRIMARY KEY (cod_modo),
    CONSTRAINT AK_MODO_TRANSPORTE_NOMBRE UNIQUE (nombre_modo),
    CONSTRAINT DOM_MODO_TRANSPORTE__COD_MODO CHECK (TRIM(cod_modo) <> ''),
    CONSTRAINT DOM_MODO_TRANSPORTE__NOMBRE_MODO CHECK (TRIM(nombre_modo) <> '')
);

-- 5. TRAMO_MODO (interrelación M:N de modos admitidos en cada Tramo_Via)
CREATE TABLE Tramo_Modo (
    cod_via  VARCHAR(30) NOT NULL,
    cod_modo VARCHAR(20) NOT NULL,
    CONSTRAINT PK_TRAMO_MODO PRIMARY KEY (cod_via, cod_modo),
    CONSTRAINT FK_TRAMO_MODO_VIA FOREIGN KEY (cod_via)
        REFERENCES Tramo_Via (cod_via)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_TRAMO_MODO_MODO FOREIGN KEY (cod_modo)
        REFERENCES Modo_Transporte (cod_modo)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 6. PARADA_TRANSPORTE
--    (Obs. 7: cod_modo reemplaza atributo libre modalidad; hereda de Punto_Itinerario)
CREATE TABLE Parada_Transporte (
    cod_terminal          VARCHAR(30)   NOT NULL,
    nombre_parada         VARCHAR(150)  NOT NULL,
    cod_modo              VARCHAR(20)   NOT NULL,
    tarifa_basica         NUMERIC(10,2) NOT NULL,
    nivel_accesibilidad   SMALLINT      NOT NULL,
    hora_apertura         TIME          NOT NULL,
    hora_cierre           TIME          NOT NULL,
    estado_disponibilidad VARCHAR(25)   NOT NULL,
    frecuencia_min        INTEGER       NOT NULL,
    aforo_max             INTEGER       NOT NULL,
    latitud               NUMERIC(9,6)  NOT NULL,
    longitud              NUMERIC(9,6)  NOT NULL,
    elevacion             NUMERIC(8,2)  NOT NULL,
    techo                 BOOLEAN       NOT NULL DEFAULT FALSE,
    iluminacion_nocturna  BOOLEAN       NOT NULL DEFAULT FALSE,
    taquilla              BOOLEAN       NOT NULL DEFAULT FALSE,
    vigilancia            BOOLEAN       NOT NULL DEFAULT FALSE,
    estac_transferencia   BOOLEAN       NOT NULL DEFAULT FALSE,
    resguardo_bicicletas  BOOLEAN       NOT NULL DEFAULT FALSE,
    id_punto_itin         INTEGER       NOT NULL,
    CONSTRAINT PK_PARADA_TRANSPORTE PRIMARY KEY (cod_terminal),
    CONSTRAINT AK_PARADA_PUNTO_ITIN UNIQUE (id_punto_itin),
    CONSTRAINT FK_PARADA_TRANSPORTE_MODO_TRANSPORTE FOREIGN KEY (cod_modo)
        REFERENCES Modo_Transporte (cod_modo)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_PARADA_TRANSPORTE_PUNTO_ITIN FOREIGN KEY (id_punto_itin)
        REFERENCES Punto_Itinerario (id_punto_itin)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_PARADA_TRANSPORTE__COD_TERMINAL CHECK (TRIM(cod_terminal) <> ''),
    CONSTRAINT DOM_PARADA_TRANSPORTE__NOMBRE_PARADA CHECK (TRIM(nombre_parada) <> ''),
    CONSTRAINT DOM_PARADA_TRANSPORTE__TARIFA CHECK (tarifa_basica >= 0),
    CONSTRAINT DOM_PARADA_TRANSPORTE__ACCESIBILIDAD CHECK (nivel_accesibilidad BETWEEN 0 AND 5),
    CONSTRAINT DOM_PARADA_TRANSPORTE__ESTADO CHECK (
        estado_disponibilidad IN ('Activa', 'En mantenimiento', 'Fuera de servicio')
    ),
    CONSTRAINT DOM_PARADA_TRANSPORTE__FREC CHECK (frecuencia_min > 0),
    CONSTRAINT DOM_PARADA_TRANSPORTE__AFORO CHECK (aforo_max > 0),
    CONSTRAINT DOM_PARADA_TRANSPORTE__LATITUD CHECK (latitud BETWEEN -90 AND 90),
    CONSTRAINT DOM_PARADA_TRANSPORTE__LONGITUD CHECK (longitud BETWEEN -180 AND 180),
    CONSTRAINT DOM_PARADA_TRANSPORTE__ELEVACION CHECK (elevacion >= 0),
    CONSTRAINT EXP_PARADA_TRANSPORTE_R_1 CHECK (hora_cierre > hora_apertura)
);

-- 7. ADYACENTE_A (interrelación M:N entre Parada_Transporte y Tramo_Via)
CREATE TABLE Adyacente_A (
    cod_terminal VARCHAR(30) NOT NULL,
    cod_via      VARCHAR(30) NOT NULL,
    CONSTRAINT PK_ADYACENTE_A PRIMARY KEY (cod_terminal, cod_via),
    CONSTRAINT FK_ADYACENTE_A_PARADA FOREIGN KEY (cod_terminal)
        REFERENCES Parada_Transporte (cod_terminal)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_ADYACENTE_A_VIA FOREIGN KEY (cod_via)
        REFERENCES Tramo_Via (cod_via)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- 8. CERCA_DE (interrelación M:N con atributo distancia_m entre Parada_Transporte y Hito_Turistico)
CREATE TABLE Cerca_De (
    cod_terminal  VARCHAR(30)   NOT NULL,
    cod_estado    VARCHAR(6)    NOT NULL,
    cod_municipio VARCHAR(10)   NOT NULL,
    cod_parroquia VARCHAR(10)   NOT NULL,
    nombre_hito   VARCHAR(150)  NOT NULL,
    distancia_m   NUMERIC(10,2) NOT NULL,
    CONSTRAINT PK_CERCA_DE PRIMARY KEY (cod_terminal, cod_estado, cod_municipio, cod_parroquia, nombre_hito),
    CONSTRAINT FK_CERCA_DE_PARADA FOREIGN KEY (cod_terminal)
        REFERENCES Parada_Transporte (cod_terminal)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_CERCA_DE_HITO FOREIGN KEY (cod_estado, cod_municipio, cod_parroquia, nombre_hito)
        REFERENCES Hito_Turistico (cod_estado, cod_municipio, cod_parroquia, nombre_hito)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT DOM_CERCA_DE__DISTANCIA CHECK (distancia_m > 0)
);

-- 9. RUTA (entidad débil identificante de MUNICIPIO; superclase disjunta total de Ruta_Fija y Ruta_Dinamica)
CREATE TABLE Ruta (
    cod_estado           VARCHAR(6)   NOT NULL,
    cod_municipio        VARCHAR(10)  NOT NULL,
    nombre_ruta          VARCHAR(150) NOT NULL,
    duracion_estimada    INTEGER      NOT NULL,
    mejor_horario_inicio TIME         NOT NULL,
    nivel_dificultad     VARCHAR(15)  NOT NULL,
    ambito               VARCHAR(15)  NOT NULL,
    tipo_ruta            VARCHAR(15)  NOT NULL,
    id_obj_evaluable     INTEGER      NOT NULL,
    CONSTRAINT PK_RUTA PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta),
    CONSTRAINT AK_RUTA_OBJ_EVAL UNIQUE (id_obj_evaluable),
    CONSTRAINT FK_RUTA_MUNICIPIO FOREIGN KEY (cod_estado, cod_municipio)
        REFERENCES Municipio (cod_estado, cod_municipio)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_RUTA_OBJ_EVAL FOREIGN KEY (id_obj_evaluable)
        REFERENCES Objeto_Evaluable (id_obj_evaluable)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_RUTA__NOMBRE_RUTA CHECK (TRIM(nombre_ruta) <> ''),
    CONSTRAINT DOM_RUTA__DURACION CHECK (duracion_estimada > 0),
    CONSTRAINT DOM_RUTA__DIFICULTAD CHECK (nivel_dificultad IN ('Baja', 'Media', 'Alta', 'Extrema')),
    CONSTRAINT DOM_RUTA__AMBITO CHECK (ambito IN ('Urbana', 'Rural', 'Mixta')),
    CONSTRAINT DOM_RUTA__TIPO CHECK (tipo_ruta IN ('Fija', 'Dinamica'))
);

-- 10. RUTA_FIJA (subclase de Ruta diseñada por un experto curador)
CREATE TABLE Ruta_Fija (
    cod_estado      VARCHAR(6)   NOT NULL,
    cod_municipio   VARCHAR(10)  NOT NULL,
    nombre_ruta     VARCHAR(150) NOT NULL,
    experto_curador VARCHAR(120) NOT NULL,
    CONSTRAINT PK_RUTA_FIJA PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta),
    CONSTRAINT FK_RUTA_FIJA_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT DOM_RUTA_FIJA__EXPERTO_CURADOR CHECK (TRIM(experto_curador) <> '')
);

-- 11. RUTA_DINAMICA (subclase de Ruta personalizada por un Visitante)
CREATE TABLE Ruta_Dinamica (
    cod_estado    VARCHAR(6)   NOT NULL,
    cod_municipio VARCHAR(10)  NOT NULL,
    nombre_ruta   VARCHAR(150) NOT NULL,
    id_usuario    INTEGER      NOT NULL,
    CONSTRAINT PK_RUTA_DINAMICA PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta),
    CONSTRAINT FK_RUTA_DINAMICA_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_RUTA_DINAMICA_VISITANTE FOREIGN KEY (id_usuario)
        REFERENCES Visitante (id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 12. PREFIERE_MODO (interrelación M:N entre Ruta_Dinamica y Modo_Transporte)
CREATE TABLE Prefiere_Modo (
    cod_estado    VARCHAR(6)   NOT NULL,
    cod_municipio VARCHAR(10)  NOT NULL,
    nombre_ruta   VARCHAR(150) NOT NULL,
    cod_modo      VARCHAR(20)  NOT NULL,
    CONSTRAINT PK_PREFIERE_MODO PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta, cod_modo),
    CONSTRAINT FK_PREFIERE_MODO_RUTA_DIN FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta_Dinamica (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_PREFIERE_MODO_MODO FOREIGN KEY (cod_modo)
        REFERENCES Modo_Transporte (cod_modo)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 13. RUTA_CATEGORIA (interrelación M:N entre Ruta y Categoria)
CREATE TABLE Ruta_Categoria (
    cod_estado    VARCHAR(6)   NOT NULL,
    cod_municipio VARCHAR(10)  NOT NULL,
    nombre_ruta   VARCHAR(150) NOT NULL,
    id_categoria  INTEGER      NOT NULL,
    CONSTRAINT PK_RUTA_CATEGORIA PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta, id_categoria),
    CONSTRAINT FK_RUTA_CATEGORIA_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_RUTA_CATEGORIA_CAT FOREIGN KEY (id_categoria)
        REFERENCES Categoria (id_categoria)
        ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 14. SIRVE_A (Nueva — Obs. 7: interrelación M:N directa entre Ruta y Parada_Transporte)
CREATE TABLE Sirve_A (
    cod_estado    VARCHAR(6)   NOT NULL,
    cod_municipio VARCHAR(10)  NOT NULL,
    nombre_ruta   VARCHAR(150) NOT NULL,
    cod_terminal  VARCHAR(30)  NOT NULL,
    CONSTRAINT PK_SIRVE_A PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta, cod_terminal),
    CONSTRAINT FK_SIRVE_A_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_SIRVE_A_PARADA FOREIGN KEY (cod_terminal)
        REFERENCES Parada_Transporte (cod_terminal)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- 15. ITINERARIO_PASO (entidad débil de Ruta; excluye derivado tiempo_acumulado_min)
CREATE TABLE Itinerario_Paso (
    cod_estado                VARCHAR(6)   NOT NULL,
    cod_municipio             VARCHAR(10)  NOT NULL,
    nombre_ruta               VARCHAR(150) NOT NULL,
    nro_paso                  INTEGER      NOT NULL,
    tiempo_desde_anterior_min INTEGER      NOT NULL,
    id_punto_itin             INTEGER      NOT NULL,
    CONSTRAINT PK_ITINERARIO_PASO PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta, nro_paso),
    CONSTRAINT FK_ITINERARIO_PASO_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_ITINERARIO_PASO_PUNTO FOREIGN KEY (id_punto_itin)
        REFERENCES Punto_Itinerario (id_punto_itin)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_ITINERARIO_PASO__NRO CHECK (nro_paso >= 1),
    CONSTRAINT DOM_ITINERARIO_PASO__TIEMPO CHECK (tiempo_desde_anterior_min >= 0)
);

-- 16. RECORRE_TRAMO (interrelación M:N con atributo orden_tramo entre Itinerario_Paso y Tramo_Via)
CREATE TABLE Recorre_Tramo (
    cod_estado    VARCHAR(6)   NOT NULL,
    cod_municipio VARCHAR(10)  NOT NULL,
    nombre_ruta   VARCHAR(150) NOT NULL,
    nro_paso      INTEGER      NOT NULL,
    cod_via       VARCHAR(30)  NOT NULL,
    orden_tramo   INTEGER      NOT NULL,
    CONSTRAINT PK_RECORRE_TRAMO PRIMARY KEY (cod_estado, cod_municipio, nombre_ruta, nro_paso, cod_via),
    CONSTRAINT AK_RECORRE_TRAMO_ORDEN UNIQUE (cod_estado, cod_municipio, nombre_ruta, nro_paso, orden_tramo),
    CONSTRAINT FK_RECORRE_TRAMO_PASO FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta, nro_paso)
        REFERENCES Itinerario_Paso (cod_estado, cod_municipio, nombre_ruta, nro_paso)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_RECORRE_TRAMO_VIA FOREIGN KEY (cod_via)
        REFERENCES Tramo_Via (cod_via)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_RECORRE_TRAMO__ORDEN CHECK (orden_tramo >= 1)
);

-- 17. HISTORIAL_RECORRIDO (excluye atributo derivado duracion_real)
CREATE TABLE Historial_Recorrido (
    id_recorrido      INTEGER GENERATED BY DEFAULT AS IDENTITY,
    fecha_hora_inicio TIMESTAMP    NOT NULL,
    fecha_hora_fin    TIMESTAMP,
    completado        BOOLEAN      NOT NULL DEFAULT FALSE,
    cod_estado        VARCHAR(6)   NOT NULL,
    cod_municipio     VARCHAR(10)  NOT NULL,
    nombre_ruta       VARCHAR(150) NOT NULL,
    id_usuario        INTEGER      NOT NULL,
    CONSTRAINT PK_HISTORIAL_RECORRIDO PRIMARY KEY (id_recorrido),
    CONSTRAINT FK_HISTORIAL_RECORRIDO_RUTA FOREIGN KEY (cod_estado, cod_municipio, nombre_ruta)
        REFERENCES Ruta (cod_estado, cod_municipio, nombre_ruta)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT FK_HISTORIAL_RECORRIDO_VISITANTE FOREIGN KEY (id_usuario)
        REFERENCES Visitante (id_usuario)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT EXP_HISTORIAL_RECORRIDO_R_1 CHECK (
        fecha_hora_fin IS NULL OR fecha_hora_fin >= fecha_hora_inicio
    )
);

-- 18. HISTORIAL_PASO (entidad débil de Historial_Recorrido)
CREATE TABLE Historial_Paso (
    id_recorrido       INTEGER   NOT NULL,
    nro_paso           INTEGER   NOT NULL,
    fecha_hora_llegada TIMESTAMP NOT NULL,
    id_punto_itin      INTEGER   NOT NULL,
    CONSTRAINT PK_HISTORIAL_PASO PRIMARY KEY (id_recorrido, nro_paso),
    CONSTRAINT FK_HISTORIAL_PASO_HIST FOREIGN KEY (id_recorrido)
        REFERENCES Historial_Recorrido (id_recorrido)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT FK_HISTORIAL_PASO_PUNTO FOREIGN KEY (id_punto_itin)
        REFERENCES Punto_Itinerario (id_punto_itin)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT DOM_HISTORIAL_PASO__NRO CHECK (nro_paso >= 1)
);
