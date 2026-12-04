/**
 * ============================================================================
 * Archivo: frontend/js/modules/m2_infraestructura.js
 * Módulo: Módulo 2 - Infraestructura Vial, Paradas, Rutas e Historiales
 * Autor responsable: Andrea Valentina Gamarra Rengifo - C.I. 28.492.138
 * Descripción: Vistas modulares ES6 para Red Vial y Catálogos (RF-CRUD-05),
 *              Paradas de Transporte (RF-CRUD-06), Rutas e Itinerarios
 *              (RF-CRUD-07), Historiales de Recorrido (RF-CRUD-08), Motor de
 *              Recomendación Inteligente y Ruteo Inclusivo (RF-VA-02),
 *              Consultas Complejas (Transbordo 5 km y Movilidad Accesible) y
 *              Reporte Estratégico Matriz de Conectividad y Aforo.
 * ============================================================================
 */
import { apiDelete, apiDownload, apiGet, apiPost, apiPut, escapeHtml } from "../api.js";
import { createDataTable } from "../components/dataTable.js";

function getPerfil(ctx) {
    return ctx?.profile?.perfil || "Visitante";
}

function canManageRuta(r, ctx) {
    const p = getPerfil(ctx);
    if (p === "Admin") return true;
    if (p === "Ente") return r?.tipo_ruta === "Fija";
    if (p === "Visitante") {
        return r?.tipo_ruta === "Dinamica" && Number(r?.id_usuario_creador) === Number(ctx?.profile?.id_usuario);
    }
    return false;
}

const TIPOS_VIA = ["Calle", "Avenida", "Bulevar", "Camineria", "Sendero", "Puente", "Escalinata"];
const ESTADOS_VIA = ["Operativa", "Restringida", "Cierre total"];
const ESTADOS_PARADA = ["Activa", "En mantenimiento", "Fuera de servicio"];
const DIFICULTADES = ["Baja", "Media", "Alta", "Extrema"];
const AMBITOS = ["Urbana", "Rural", "Mixta"];

function badgeEstadoVia(estado) {
    const map = {
        Operativa: "bg-emerald-100 text-emerald-800 border-emerald-200",
        Restringida: "bg-amber-100 text-amber-800 border-amber-200",
        "Cierre total": "bg-red-100 text-red-800 border-red-200 font-semibold",
        "Sin via asociada": "bg-gray-100 text-gray-600 border-gray-200",
    };
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        map[estado] || "bg-gray-100 text-gray-700 border-gray-200"
    }">${escapeHtml(estado)}</span>`;
}

function badgeEstadoParada(estado) {
    const map = {
        Activa: "bg-emerald-100 text-emerald-800 border-emerald-200",
        Operativa: "bg-emerald-100 text-emerald-800 border-emerald-200",
        "En mantenimiento": "bg-amber-100 text-amber-800 border-amber-200",
        "Fuera de servicio": "bg-red-100 text-red-800 border-red-200",
        "Con Restriccion": "bg-red-100 text-red-800 border-red-200",
    };
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        map[estado] || "bg-gray-100 text-gray-700 border-gray-200"
    }">${escapeHtml(estado)}</span>`;
}

function badgePendiente(pct) {
    const num = Number(pct ?? 0);
    let cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (num > 8) cls = "bg-red-50 text-red-700 border-red-200 font-semibold";
    else if (num > 5) cls = "bg-amber-50 text-amber-700 border-amber-200";
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs border ${cls}">${num.toFixed(2)}%</span>`;
}

function badgeAccesibilidad(nivel) {
    const n = Number(nivel ?? 0);
    const cls =
        n >= 4
            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
            : n >= 2
              ? "bg-amber-50 text-amber-700 border-amber-200"
              : "bg-red-50 text-red-700 border-red-200";
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border ${cls}">Nivel ${n}/5</span>`;
}

function fmtDateTime(iso) {
    if (!iso) return "En curso";
    return String(iso).replace("T", " ").slice(0, 16);
}

function toInputDateTime(iso) {
    if (!iso) return "";
    return String(iso).slice(0, 16);
}

async function fetchAuxiliares() {
    return apiGet("/api/m2/catalogos/auxiliares");
}

// ============================================================================
// 1. VISTA RED DE TRAMOS VIALES Y CATÁLOGOS (RF-CRUD-05)
// ============================================================================

async function renderViasView(container, ctx) {
    const canEdit = ["Admin", "Ente"].includes(getPerfil(ctx));
    const aux = await fetchAuxiliares();

    container.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="flex items-center space-x-2 bg-white p-1 rounded-xl border border-gray-200 shadow-xs">
                    <button data-tab="tramos" class="m2-tab-btn px-4 py-2 rounded-lg text-sm font-medium bg-primary text-white">
                        <i class="fa-solid fa-road mr-1.5"></i> Tramos Viales
                    </button>
                    <button data-tab="condiciones" class="m2-tab-btn px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100">
                        <i class="fa-solid fa-mountain mr-1.5"></i> Condiciones de Terreno
                    </button>
                    <button data-tab="modos" class="m2-tab-btn px-4 py-2 rounded-lg text-sm font-medium text-gray-600 hover:bg-gray-100">
                        <i class="fa-solid fa-bus mr-1.5"></i> Modos de Transporte
                    </button>
                </div>
                <button id="btn-m2-vias-new" type="button"
                    class="px-4 py-2 bg-secondary text-white rounded-lg text-sm font-semibold hover:bg-emerald-600 shadow-sm flex items-center">
                    <i class="fa-solid fa-plus mr-2"></i> Nuevo Tramo Vial
                </button>
            </div>

            <div class="bg-blue-50/80 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-900 flex items-center justify-between">
                <div>
                    <i class="fa-solid fa-calculator mr-1.5 text-primary"></i>
                    <strong>Atributos derivados en vivo:</strong> <code>desnivel_m</code> y <code>pendiente_pct</code> se calculan dinámicamente desde <code>VW_M2_TRAMOS_VIA_DETALLE</code> sin almacenarse físicamente.
                </div>
            </div>

            <div id="m2-vias-table-wrap"></div>
        </div>
    `;

    let activeTab = "tramos";
    let tableCtrl = null;
    const newBtn = container.querySelector("#btn-m2-vias-new");
    newBtn.classList.toggle("hidden", !canEdit);
    const tableWrap = container.querySelector("#m2-vias-table-wrap");

    function openTramoModal(existing = null) {
        const isEdit = Boolean(existing);
        const selConds = new Set((existing?.condiciones || []).map((c) => c.cod_condicion));
        const selModos = new Set((existing?.modos || []).map((m) => m.cod_modo));

        ctx.openModal({
            title: isEdit ? `Editar Tramo Vial · ${existing.cod_via}` : "Registrar Tramo Vial (SP_REGISTRAR_TRAMO_VIA_COMPLETO)",
            wide: true,
            html: `
                <form id="form-m2-tramo" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Código de Vía *</label>
                            <input name="cod_via" required maxlength="30" ${isEdit ? "readonly" : ""}
                                value="${escapeHtml(existing?.cod_via || "")}"
                                placeholder="Ej. VIA-CCS-01"
                                class="w-full px-3 py-2 text-sm border rounded-lg ${isEdit ? "bg-gray-100" : ""}">
                        </div>
                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Nombre de la Vía *</label>
                            <input name="nombre_via" required maxlength="150"
                                value="${escapeHtml(existing?.nombre_via || "")}"
                                placeholder="Ej. Av. Universidad - Tramo Histórico"
                                class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Tipo de Vía *</label>
                            <select name="tipo_via" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${TIPOS_VIA.map((t) => `<option value="${t}" ${existing?.tipo_via === t ? "selected" : ""}>${t}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Longitud (m) *</label>
                            <input name="longitud_m" type="number" step="0.01" min="0.01" required
                                value="${existing?.longitud_m ?? 250}"
                                class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Estado Vial *</label>
                            <select name="estado_via" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${ESTADOS_VIA.map((e) => `<option value="${e}" ${existing?.estado_via === e ? "selected" : ""}>${e}</option>`).join("")}
                            </select>
                        </div>
                        <div class="flex items-end pb-2">
                            <label class="inline-flex items-center space-x-2 text-sm font-medium text-gray-700 cursor-pointer">
                                <input type="checkbox" name="accesible_mov_reducida" ${existing ? (existing.accesible_mov_reducida ? "checked" : "") : "checked"} class="rounded text-primary">
                                <span>Accesible PMR</span>
                            </label>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4 bg-gray-50 p-3 rounded-lg border">
                        <div>
                            <p class="text-xs font-bold text-gray-700 uppercase mb-2">Punto Inicio (3D)</p>
                            <div class="grid grid-cols-3 gap-2">
                                <input name="lat_ini" type="number" step="0.000001" required value="${existing?.lat_ini ?? 10.506}" placeholder="Lat" class="px-2.5 py-1.5 text-xs border rounded">
                                <input name="lon_ini" type="number" step="0.000001" required value="${existing?.lon_ini ?? -66.915}" placeholder="Lon" class="px-2.5 py-1.5 text-xs border rounded">
                                <input name="elev_ini" type="number" step="0.01" min="0" required value="${existing?.elev_ini ?? 900}" placeholder="Elev (m)" class="px-2.5 py-1.5 text-xs border rounded">
                            </div>
                        </div>
                        <div>
                            <p class="text-xs font-bold text-gray-700 uppercase mb-2">Punto Fin (3D)</p>
                            <div class="grid grid-cols-3 gap-2">
                                <input name="lat_fin" type="number" step="0.000001" required value="${existing?.lat_fin ?? 10.507}" placeholder="Lat" class="px-2.5 py-1.5 text-xs border rounded">
                                <input name="lon_fin" type="number" step="0.000001" required value="${existing?.lon_fin ?? -66.914}" placeholder="Lon" class="px-2.5 py-1.5 text-xs border rounded">
                                <input name="elev_fin" type="number" step="0.01" min="0" required value="${existing?.elev_fin ?? 904}" placeholder="Elev (m)" class="px-2.5 py-1.5 text-xs border rounded">
                            </div>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <p class="text-xs font-semibold text-gray-700 mb-1.5">Condiciones de Terreno (Tramo_Condicion)</p>
                            <div class="max-h-32 overflow-y-auto border rounded-lg p-2.5 space-y-1.5 bg-white">
                                ${(aux.condiciones || [])
                                    .map(
                                        (c) => `
                                    <label class="flex items-center space-x-2 text-xs text-gray-700 cursor-pointer">
                                        <input type="checkbox" name="condiciones" value="${escapeHtml(c.cod_condicion)}" ${selConds.has(c.cod_condicion) ? "checked" : ""}>
                                        <span><strong>${escapeHtml(c.cod_condicion)}</strong> — ${escapeHtml(c.descripcion)}</span>
                                    </label>`
                                    )
                                    .join("")}
                            </div>
                        </div>
                        <div>
                            <p class="text-xs font-semibold text-gray-700 mb-1.5">Modos Admitidos (Tramo_Modo)</p>
                            <div class="max-h-32 overflow-y-auto border rounded-lg p-2.5 space-y-1.5 bg-white">
                                ${(aux.modos || [])
                                    .map(
                                        (m) => `
                                    <label class="flex items-center space-x-2 text-xs text-gray-700 cursor-pointer">
                                        <input type="checkbox" name="modos" value="${escapeHtml(m.cod_modo)}" ${selModos.has(m.cod_modo) ? "checked" : ""}>
                                        <span><strong>${escapeHtml(m.cod_modo)}</strong> — ${escapeHtml(m.nombre_modo)}</span>
                                    </label>`
                                    )
                                    .join("")}
                            </div>
                        </div>
                    </div>

                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-tramo" class="px-4 py-2 text-sm border rounded-lg hover:bg-gray-100">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-semibold hover:bg-blue-800">
                            ${isEdit ? "Guardar Cambios" : "Registrar Tramo"}
                        </button>
                    </div>
                </form>
            `,
            onRender(body) {
                body.querySelector("#btn-cancel-tramo").addEventListener("click", ctx.closeModal);
                body.querySelector("#form-m2-tramo").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const payload = {
                        nombre_via: String(fd.get("nombre_via")).trim(),
                        tipo_via: String(fd.get("tipo_via")),
                        longitud_m: Number(fd.get("longitud_m")),
                        estado_via: String(fd.get("estado_via")),
                        accesible_mov_reducida: e.target.querySelector('[name="accesible_mov_reducida"]').checked,
                        lat_ini: Number(fd.get("lat_ini")),
                        lon_ini: Number(fd.get("lon_ini")),
                        elev_ini: Number(fd.get("elev_ini")),
                        lat_fin: Number(fd.get("lat_fin")),
                        lon_fin: Number(fd.get("lon_fin")),
                        elev_fin: Number(fd.get("elev_fin")),
                        condiciones: fd.getAll("condiciones").map(String),
                        modos: fd.getAll("modos").map(String),
                    };
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m2/tramos/${encodeURIComponent(existing.cod_via)}`, payload);
                            ctx.showToast(`Tramo ${existing.cod_via} actualizado correctamente.`, "success");
                        } else {
                            payload.cod_via = String(fd.get("cod_via")).trim();
                            await apiPost("/api/m2/tramos", payload);
                            ctx.showToast(`Tramo ${payload.cod_via} registrado vía SP_REGISTRAR_TRAMO_VIA_COMPLETO.`, "success");
                        }
                        ctx.closeModal();
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    }

    async function openTramoDetail(row) {
        try {
            const det = await apiGet(`/api/m2/tramos/${encodeURIComponent(row.cod_via)}`);
            ctx.openModal({
                title: `Ficha Técnica Vial · ${det.cod_via}`,
                wide: true,
                html: `
                    <div class="space-y-4 text-sm">
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div class="p-3 bg-gray-50 rounded-lg border">
                                <p class="text-xs text-gray-500">Longitud</p>
                                <p class="font-bold text-gray-800">${det.longitud_m} m</p>
                            </div>
                            <div class="p-3 bg-blue-50 rounded-lg border border-blue-200">
                                <p class="text-xs text-blue-700">Desnivel (Derivado)</p>
                                <p class="font-bold text-primary">${det.desnivel_m} m</p>
                            </div>
                            <div class="p-3 bg-blue-50 rounded-lg border border-blue-200">
                                <p class="text-xs text-blue-700">Pendiente (Derivado)</p>
                                <p class="font-bold text-primary">${det.pendiente_pct}% · ${escapeHtml(det.clasificacion_pendiente || "")}</p>
                            </div>
                            <div class="p-3 bg-gray-50 rounded-lg border">
                                <p class="text-xs text-gray-500">Estado / PMR</p>
                                <p class="mt-0.5">${badgeEstadoVia(det.estado_via)} ${det.accesible_mov_reducida ? "✅" : "❌"}</p>
                            </div>
                        </div>
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div class="p-3 rounded-lg border">
                                <p class="text-xs font-bold uppercase text-gray-500 mb-2">Condiciones de Terreno</p>
                                <p class="text-gray-700">${escapeHtml(det.condiciones_terreno)}</p>
                            </div>
                            <div class="p-3 rounded-lg border">
                                <p class="text-xs font-bold uppercase text-gray-500 mb-2">Modos de Transporte Admitidos</p>
                                <p class="text-gray-700">${escapeHtml(det.modos_admitidos)}</p>
                            </div>
                        </div>
                        <div class="p-3 rounded-lg border">
                            <p class="text-xs font-bold uppercase text-gray-500 mb-2">Paradas Adyacentes (${det.paradas_adyacentes.length})</p>
                            ${
                                det.paradas_adyacentes.length
                                    ? `<ul class="space-y-1">${det.paradas_adyacentes
                                          .map(
                                              (p) =>
                                                  `<li class="flex justify-between text-xs py-1 border-b last:border-b-0">
                                                      <span><strong>${escapeHtml(p.cod_terminal)}</strong> — ${escapeHtml(p.nombre_parada)}</span>
                                                      ${badgeEstadoParada(p.estado_disponibilidad)}
                                                  </li>`
                                          )
                                          .join("")}</ul>`
                                    : '<p class="text-xs text-gray-400 italic">Sin paradas adyacentes registradas.</p>'
                            }
                        </div>
                    </div>
                `,
            });
        } catch (err) {
            ctx.showToast(err.message, "error");
        }
    }

    function openCatalogModal(type, existing = null) {
        const isCond = type === "condiciones";
        const isEdit = Boolean(existing);
        const codeField = isCond ? "cod_condicion" : "cod_modo";
        const textField = isCond ? "descripcion" : "nombre_modo";
        ctx.openModal({
            title: isEdit
                ? `Editar ${isCond ? "Condición" : "Modo"} · ${existing[codeField]}`
                : `Nueva ${isCond ? "Condición de Terreno" : "Modalidad de Transporte"}`,
            html: `
                <form id="form-m2-cat" class="space-y-4">
                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Código *</label>
                        <input name="code" required maxlength="20" ${isEdit ? "readonly" : ""}
                            value="${escapeHtml(existing?.[codeField] || "")}"
                            class="w-full px-3 py-2 text-sm border rounded-lg ${isEdit ? "bg-gray-100" : ""}">
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">${isCond ? "Descripción *" : "Nombre del Modo *"}</label>
                        <input name="label" required maxlength="${isCond ? 120 : 80}"
                            value="${escapeHtml(existing?.[textField] || "")}"
                            class="w-full px-3 py-2 text-sm border rounded-lg">
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cat-cancel" class="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-semibold">Guardar</button>
                    </div>
                </form>
            `,
            onRender(body) {
                body.querySelector("#btn-cat-cancel").addEventListener("click", ctx.closeModal);
                body.querySelector("#form-m2-cat").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const code = String(fd.get("code")).trim();
                    const label = String(fd.get("label")).trim();
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m2/catalogos/${type}/${encodeURIComponent(code)}`, { [textField]: label });
                        } else {
                            await apiPost(`/api/m2/catalogos/${type}`, { [codeField]: code, [textField]: label });
                        }
                        ctx.showToast("Catálogo guardado correctamente.", "success");
                        ctx.closeModal();
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    }

    function mountTab(tab) {
        activeTab = tab;
        container.querySelectorAll(".m2-tab-btn").forEach((b) => {
            const isActive = b.dataset.tab === tab;
            b.className = `m2-tab-btn px-4 py-2 rounded-lg text-sm font-medium ${
                isActive ? "bg-primary text-white" : "text-gray-600 hover:bg-gray-100"
            }`;
        });

        if (tab === "tramos") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-2"></i> Nuevo Tramo Vial';
            tableCtrl = createDataTable(tableWrap, {
                endpoint: "/api/m2/tramos",
                defaultSort: "cod_via",
                searchPlaceholder: "Buscar por código, nombre o condición...",
                filters: [
                    { key: "tipo_via", label: "Tipo", placeholder: "Tipo: Todos", options: TIPOS_VIA.map((v) => ({ value: v, label: v })) },
                    { key: "estado_via", label: "Estado", placeholder: "Estado: Todos", options: ESTADOS_VIA.map((v) => ({ value: v, label: v })) },
                    {
                        key: "accesible_mov_reducida",
                        label: "PMR",
                        placeholder: "PMR: Todos",
                        options: [
                            { value: "true", label: "Solo accesibles" },
                            { value: "false", label: "No accesibles" },
                        ],
                    },
                ],
                columns: [
                    { key: "cod_via", label: "Código", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold text-primary">${escapeHtml(r.cod_via)}</span>` },
                    { key: "nombre_via", label: "Tramo Vial", sortable: true, render: (r) => `<div class="font-medium text-gray-800">${escapeHtml(r.nombre_via)}</div><div class="text-xs text-gray-500">${escapeHtml(r.tipo_via)} · ${escapeHtml(r.condiciones_terreno)}</div>` },
                    { key: "longitud_m", label: "Long. (m)", sortable: true, render: (r) => `${r.longitud_m} m` },
                    { key: "desnivel_m", label: "Desnivel (m)", sortable: true, render: (r) => `<span class="font-mono text-xs">${r.desnivel_m > 0 ? "+" : ""}${r.desnivel_m} m</span>` },
                    { key: "pendiente_pct", label: "Pendiente", sortable: true, render: (r) => badgePendiente(r.pendiente_pct) },
                    { key: "estado_via", label: "Estado", sortable: true, render: (r) => badgeEstadoVia(r.estado_via) },
                    { key: "accesible_mov_reducida", label: "PMR", render: (r) => (r.accesible_mov_reducida ? '<span class="text-emerald-600 font-semibold text-xs">Sí</span>' : '<span class="text-red-500 text-xs">No</span>') },
                ],
                actions: [
                    { label: "Ver ficha", icon: "fa-solid fa-eye", className: "px-2 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50", onClick: (r) => openTramoDetail(r) },
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100",
                        visible: () => canEdit,
                        onClick: async (r) => {
                            const det = await apiGet(`/api/m2/tramos/${encodeURIComponent(r.cod_via)}`);
                            openTramoModal(det);
                        },
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        visible: () => canEdit,
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar tramo vial ${r.cod_via}?`)) return;
                            try {
                                await apiDelete(`/api/m2/tramos/${encodeURIComponent(r.cod_via)}`);
                                ctx.showToast(`Tramo ${r.cod_via} eliminado.`, "success");
                                tableCtrl.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ],
            });
        } else if (tab === "condiciones") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-2"></i> Nueva Condición';
            tableCtrl = createDataTable(tableWrap, {
                endpoint: "/api/m2/catalogos/condiciones",
                defaultSort: "cod_condicion",
                searchPlaceholder: "Buscar condición de terreno...",
                columns: [
                    { key: "cod_condicion", label: "Código", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold text-primary">${escapeHtml(r.cod_condicion)}</span>` },
                    { key: "descripcion", label: "Descripción", sortable: true },
                ],
                actions: [
                    { label: "Editar", icon: "fa-solid fa-pen", visible: () => canEdit, onClick: (r) => openCatalogModal("condiciones", r) },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        visible: () => canEdit,
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar condición ${r.cod_condicion}?`)) return;
                            try {
                                await apiDelete(`/api/m2/catalogos/condiciones/${encodeURIComponent(r.cod_condicion)}`);
                                ctx.showToast("Condición eliminada.", "success");
                                tableCtrl.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ],
            });
        } else {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-2"></i> Nuevo Modo';
            tableCtrl = createDataTable(tableWrap, {
                endpoint: "/api/m2/catalogos/modos",
                defaultSort: "cod_modo",
                searchPlaceholder: "Buscar modalidad de transporte...",
                columns: [
                    { key: "cod_modo", label: "Código", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold text-primary">${escapeHtml(r.cod_modo)}</span>` },
                    { key: "nombre_modo", label: "Modalidad de Transporte", sortable: true },
                ],
                actions: [
                    { label: "Editar", icon: "fa-solid fa-pen", visible: () => canEdit, onClick: (r) => openCatalogModal("modos", r) },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        visible: () => canEdit,
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar modo ${r.cod_modo}?`)) return;
                            try {
                                await apiDelete(`/api/m2/catalogos/modos/${encodeURIComponent(r.cod_modo)}`);
                                ctx.showToast("Modo eliminado.", "success");
                                tableCtrl.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ],
            });
        }
    }

    container.querySelectorAll(".m2-tab-btn").forEach((b) => {
        b.addEventListener("click", () => mountTab(b.dataset.tab));
    });
    newBtn.addEventListener("click", () => {
        if (activeTab === "tramos") openTramoModal(null);
        else openCatalogModal(activeTab, null);
    });

    mountTab("tramos");
}

// ============================================================================
// 2. VISTA PARADAS DE TRANSPORTE (RF-CRUD-06)
// ============================================================================

async function renderParadasView(container, ctx) {
    const canEdit = ["Admin", "Ente"].includes(getPerfil(ctx));
    const aux = await fetchAuxiliares();

    container.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 class="text-base font-bold text-gray-800">Gestión de Paradas de Transporte</h3>
                    <p class="text-xs text-gray-500">Modalidad normalizada (<code>cod_modo → Modo_Transporte</code>), equipamiento inclusivo, <code>Adyacente_A</code>, <code>Cerca_De</code> y <code>Sirve_A</code>.</p>
                </div>
                <button id="btn-m2-parada-new" type="button"
                    class="px-4 py-2 bg-secondary text-white rounded-lg text-sm font-semibold hover:bg-emerald-600 shadow-sm">
                    <i class="fa-solid fa-plus mr-2"></i> Nueva Parada
                </button>
            </div>
            <div id="m2-paradas-table"></div>
        </div>
    `;

    let tableCtrl = null;

    function openParadaModal(existing = null) {
        const isEdit = Boolean(existing);
        const selVias = new Set((existing?.vias_adyacentes || []).map((v) => v.cod_via));
        ctx.openModal({
            title: isEdit ? `Editar Parada · ${existing.cod_terminal}` : "Registrar Parada de Transporte (SP_REGISTRAR_PARADA_COMPLETA)",
            wide: true,
            html: `
                <form id="form-m2-parada" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Código Terminal *</label>
                            <input name="cod_terminal" required maxlength="30" ${isEdit ? "readonly" : ""}
                                value="${escapeHtml(existing?.cod_terminal || "")}" placeholder="Ej. MET-CCS-01"
                                class="w-full px-3 py-2 text-sm border rounded-lg ${isEdit ? "bg-gray-100" : ""}">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Nombre Parada *</label>
                            <input name="nombre_parada" required maxlength="150"
                                value="${escapeHtml(existing?.nombre_parada || "")}" placeholder="Ej. Estación Capitolio"
                                class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Modalidad (Modo_Transporte) *</label>
                            <select name="cod_modo" required class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${(aux.modos || [])
                                    .map(
                                        (m) =>
                                            `<option value="${escapeHtml(m.cod_modo)}" ${existing?.cod_modo === m.cod_modo ? "selected" : ""}>${escapeHtml(m.nombre_modo)} (${escapeHtml(m.cod_modo)})</option>`
                                    )
                                    .join("")}
                            </select>
                        </div>
                    </div>

                    <div class="bg-gray-50 p-3 rounded-lg border">
                        <p class="text-xs font-bold uppercase text-gray-600 mb-2">Equipamiento e Instalaciones (Booleanos)</p>
                        <div class="grid grid-cols-2 md:grid-cols-6 gap-2 text-xs">
                            ${[
                                ["techo", "Techo"],
                                ["iluminacion_nocturna", "Iluminación"],
                                ["taquilla", "Taquilla"],
                                ["vigilancia", "Vigilancia"],
                                ["estac_transferencia", "Estacionamiento"],
                                ["resguardo_bicicletas", "Bicicletas"],
                            ]
                                .map(
                                    ([k, lbl]) => `
                                <label class="flex items-center space-x-2 cursor-pointer">
                                    <input type="checkbox" name="${k}" ${existing?.[k] ? "checked" : ""}>
                                    <span>${lbl}</span>
                                </label>`
                                )
                                .join("")}
                        </div>
                    </div>

                    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Tarifa Básica (Bs) *</label>
                            <input name="tarifa_basica" type="number" step="0.01" min="0" required value="${existing?.tarifa_basica ?? 10}" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Aforo Máximo *</label>
                            <input name="aforo_max" type="number" min="1" required value="${existing?.aforo_max ?? 200}" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Frecuencia (min) *</label>
                            <input name="frecuencia_min" type="number" min="1" required value="${existing?.frecuencia_min ?? 6}" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Accesibilidad *</label>
                            <select name="nivel_accesibilidad" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${[5, 4, 3, 2, 1, 0]
                                    .map((n) => `<option value="${n}" ${(existing?.nivel_accesibilidad ?? 4) === n ? "selected" : ""}>Nivel ${n}${n >= 4 ? " (Rampa y Ascensor)" : ""}</option>`)
                                    .join("")}
                            </select>
                        </div>
                    </div>

                    <div class="grid grid-cols-2 md:grid-cols-6 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Apertura *</label>
                            <input name="hora_apertura" type="time" required value="${escapeHtml(String(existing?.hora_apertura || "06:00").slice(0, 5))}" class="w-full px-2.5 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Cierre *</label>
                            <input name="hora_cierre" type="time" required value="${escapeHtml(String(existing?.hora_cierre || "22:00").slice(0, 5))}" class="w-full px-2.5 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Estado *</label>
                            <select name="estado_disponibilidad" class="w-full px-2.5 py-2 text-sm border rounded-lg bg-white">
                                ${ESTADOS_PARADA.map((e) => `<option value="${e}" ${existing?.estado_disponibilidad === e ? "selected" : ""}>${e}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Latitud *</label>
                            <input name="latitud" type="number" step="0.000001" required value="${existing?.latitud ?? 10.506}" class="w-full px-2.5 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Longitud *</label>
                            <input name="longitud" type="number" step="0.000001" required value="${existing?.longitud ?? -66.915}" class="w-full px-2.5 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Elevación (m) *</label>
                            <input name="elevacion" type="number" step="0.01" min="0" required value="${existing?.elevacion ?? 900}" class="w-full px-2.5 py-2 text-sm border rounded-lg">
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Vías Adyacentes Obligatorias (Adyacente_A · 1,N) *</label>
                        <div class="max-h-32 overflow-y-auto border rounded-lg p-2.5 grid grid-cols-1 md:grid-cols-2 gap-1.5 bg-white">
                            ${(aux.tramos || [])
                                .map(
                                    (t) => `
                                <label class="flex items-center space-x-2 text-xs cursor-pointer">
                                    <input type="checkbox" name="cod_vias" value="${escapeHtml(t.cod_via)}" ${selVias.has(t.cod_via) ? "checked" : ""}>
                                    <span><strong>${escapeHtml(t.cod_via)}</strong> · ${escapeHtml(t.nombre_via)} (${escapeHtml(t.estado_via)})</span>
                                </label>`
                                )
                                .join("")}
                        </div>
                    </div>

                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-parada" class="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-secondary hover:bg-emerald-600 text-white rounded-lg font-semibold shadow-sm">
                            <i class="fa-solid fa-floppy-disk mr-1.5"></i> ${isEdit ? "Guardar Cambios" : "Guardar Parada"}
                        </button>
                    </div>
                </form>
            `,
            onRender(body) {
                body.querySelector("#btn-cancel-parada").addEventListener("click", ctx.closeModal);
                body.querySelector("#form-m2-parada").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const codVias = fd.getAll("cod_vias").map(String);
                    if (!codVias.length) {
                        ctx.showToast("RR-M2-09: Debe seleccionar al menos una vía adyacente.", "warning");
                        return;
                    }
                    const payload = {
                        nombre_parada: String(fd.get("nombre_parada")).trim(),
                        cod_modo: String(fd.get("cod_modo")),
                        tarifa_basica: Number(fd.get("tarifa_basica")),
                        nivel_accesibilidad: Number(fd.get("nivel_accesibilidad")),
                        hora_apertura: `${fd.get("hora_apertura")}:00`,
                        hora_cierre: `${fd.get("hora_cierre")}:00`,
                        estado_disponibilidad: String(fd.get("estado_disponibilidad")),
                        frecuencia_min: Number(fd.get("frecuencia_min")),
                        aforo_max: Number(fd.get("aforo_max")),
                        latitud: Number(fd.get("latitud")),
                        longitud: Number(fd.get("longitud")),
                        elevacion: Number(fd.get("elevacion")),
                        techo: e.target.querySelector('[name="techo"]').checked,
                        iluminacion_nocturna: e.target.querySelector('[name="iluminacion_nocturna"]').checked,
                        taquilla: e.target.querySelector('[name="taquilla"]').checked,
                        vigilancia: e.target.querySelector('[name="vigilancia"]').checked,
                        estac_transferencia: e.target.querySelector('[name="estac_transferencia"]').checked,
                        resguardo_bicicletas: e.target.querySelector('[name="resguardo_bicicletas"]').checked,
                        cod_vias: codVias,
                    };
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m2/paradas/${encodeURIComponent(existing.cod_terminal)}`, payload);
                            ctx.showToast(`Parada ${existing.cod_terminal} actualizada.`, "success");
                        } else {
                            payload.cod_terminal = String(fd.get("cod_terminal")).trim();
                            await apiPost("/api/m2/paradas", payload);
                            ctx.showToast(`Parada ${payload.cod_terminal} registrada correctamente.`, "success");
                        }
                        ctx.closeModal();
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    }

    async function openParadaRelationsModal(codTerminal) {
        const [det, rutasRes] = await Promise.all([
            apiGet(`/api/m2/paradas/${encodeURIComponent(codTerminal)}`),
            apiGet("/api/m2/rutas", { page_size: 100 }),
        ]);
        const rutasList = rutasRes.items || [];

        ctx.openModal({
            title: `Conectividad de Parada · ${det.cod_terminal} (${det.nombre_parada})`,
            wide: true,
            html: `
                <div class="space-y-5 text-sm">
                    <div class="flex flex-wrap gap-2 items-center text-xs">
                        ${badgeEstadoParada(det.estado_disponibilidad)}
                        ${badgeEstadoVia(det.estado_via_adyacente)}
                        ${badgeAccesibilidad(det.nivel_accesibilidad)}
                        <span class="px-2 py-0.5 rounded bg-blue-50 text-primary border border-blue-200">${escapeHtml(det.modalidad)}</span>
                        <span class="px-2 py-0.5 rounded bg-gray-100 text-gray-700">ID Punto_Itinerario: ${det.id_punto_itin}</span>
                    </div>

                    <!-- Adyacente_A -->
                    <div class="p-3.5 border rounded-xl bg-gray-50/70 space-y-2">
                        <h4 class="text-xs font-bold uppercase text-gray-700">1. Vías Adyacentes (Adyacente_A)</h4>
                        <div class="space-y-1">
                            ${det.vias_adyacentes
                                .map(
                                    (v) => `
                                <div class="flex items-center justify-between bg-white px-3 py-1.5 rounded border text-xs">
                                    <span><strong>${escapeHtml(v.cod_via)}</strong> — ${escapeHtml(v.nombre_via)} ${badgeEstadoVia(v.estado_via)}</span>
                                    <button type="button" data-del-via="${escapeHtml(v.cod_via)}" class="text-red-600 hover:underline">Quitar</button>
                                </div>`
                                )
                                .join("")}
                        </div>
                        <form id="form-add-via" class="flex gap-2 pt-1">
                            <select name="cod_via" class="flex-1 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${(aux.tramos || []).map((t) => `<option value="${escapeHtml(t.cod_via)}">${escapeHtml(t.cod_via)} — ${escapeHtml(t.nombre_via)} (${escapeHtml(t.estado_via)})</option>`).join("")}
                            </select>
                            <button class="px-3 py-1.5 text-xs bg-primary text-white rounded-lg font-medium">Vincular Vía</button>
                        </form>
                    </div>

                    <!-- Cerca_De -->
                    <div class="p-3.5 border rounded-xl bg-gray-50/70 space-y-2">
                        <h4 class="text-xs font-bold uppercase text-gray-700">2. Hitos Turísticos Cercanos (Cerca_De)</h4>
                        <div class="space-y-1">
                            ${
                                det.hitos_cercanos.length
                                    ? det.hitos_cercanos
                                          .map(
                                              (h) => `
                                        <div class="flex items-center justify-between bg-white px-3 py-1.5 rounded border text-xs">
                                            <span><strong>${escapeHtml(h.nombre_hito)}</strong> (${escapeHtml(h.cod_estado)}/${escapeHtml(h.cod_municipio)}) · <strong>${h.distancia_m} m</strong></span>
                                            <button type="button" data-del-cerca='${escapeHtml(JSON.stringify(h))}' class="text-red-600 hover:underline">Quitar</button>
                                        </div>`
                                          )
                                          .join("")
                                    : '<p class="text-xs text-gray-400 italic">Sin hitos vinculados en Cerca_De.</p>'
                            }
                        </div>
                        <form id="form-add-cerca" class="flex flex-wrap gap-2 pt-1">
                            <select name="hito_idx" class="flex-1 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${(aux.hitos || [])
                                    .map((h, i) => `<option value="${i}">${escapeHtml(h.nombre_hito)} (${escapeHtml(h.cod_estado)}/${escapeHtml(h.cod_municipio)}/${escapeHtml(h.cod_parroquia)})</option>`)
                                    .join("")}
                            </select>
                            <input name="distancia_m" type="number" min="1" step="1" value="150" placeholder="Distancia (m)" class="w-28 text-xs border rounded-lg px-2 py-1.5">
                            <button class="px-3 py-1.5 text-xs bg-primary text-white rounded-lg font-medium">Vincular Hito</button>
                        </form>
                    </div>

                    <!-- Sirve_A -->
                    <div class="p-3.5 border rounded-xl bg-gray-50/70 space-y-2">
                        <h4 class="text-xs font-bold uppercase text-gray-700">3. Rutas Servidas (Sirve_A · Obs. 7 / RR-M2-09)</h4>
                        <div class="space-y-1">
                            ${
                                det.rutas_servidas.length
                                    ? det.rutas_servidas
                                          .map(
                                              (r) => `
                                        <div class="flex items-center justify-between bg-white px-3 py-1.5 rounded border text-xs">
                                            <span><strong>${escapeHtml(r.nombre_ruta)}</strong> (${escapeHtml(r.cod_estado)}/${escapeHtml(r.cod_municipio)}) · ${escapeHtml(r.tipo_ruta)}</span>
                                            <button type="button" data-del-sirve='${escapeHtml(JSON.stringify(r))}' class="text-red-600 hover:underline">Quitar</button>
                                        </div>`
                                          )
                                          .join("")
                                    : '<p class="text-xs text-gray-400 italic">Sin rutas asociadas en Sirve_A.</p>'
                            }
                        </div>
                        <form id="form-add-sirve" class="flex gap-2 pt-1">
                            <select name="ruta_idx" class="flex-1 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${rutasList
                                    .map((r, i) => `<option value="${i}">${escapeHtml(r.nombre_ruta)} (${escapeHtml(r.cod_estado)}/${escapeHtml(r.cod_municipio)})</option>`)
                                    .join("")}
                            </select>
                            <button class="px-3 py-1.5 text-xs bg-secondary text-white rounded-lg font-medium">Asociar Ruta</button>
                        </form>
                    </div>
                </div>
            `,
            onRender(body) {
                if (!canEdit) {
                    body.querySelectorAll("form, [data-del-via], [data-del-cerca], [data-del-sirve]").forEach((el) => el.classList.add("hidden"));
                    return;
                }
                body.querySelector("#form-add-via").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    try {
                        await apiPost(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/vias`, {
                            cod_via: e.target.cod_via.value,
                        });
                        ctx.showToast("Vía vinculada en Adyacente_A.", "success");
                        tableCtrl.reload();
                        openParadaRelationsModal(codTerminal);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-via]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        try {
                            await apiDelete(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/vias/${encodeURIComponent(btn.dataset.delVia)}`);
                            ctx.showToast("Vía desvinculada.", "success");
                            tableCtrl.reload();
                            openParadaRelationsModal(codTerminal);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });

                body.querySelector("#form-add-cerca").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const h = aux.hitos[Number(e.target.hito_idx.value)];
                    try {
                        await apiPost(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/cerca-de`, {
                            cod_estado: h.cod_estado,
                            cod_municipio: h.cod_municipio,
                            cod_parroquia: h.cod_parroquia,
                            nombre_hito: h.nombre_hito,
                            distancia_m: Number(e.target.distancia_m.value),
                        });
                        ctx.showToast("Hito vinculado en Cerca_De.", "success");
                        tableCtrl.reload();
                        openParadaRelationsModal(codTerminal);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-cerca]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        const h = JSON.parse(btn.dataset.delCerca);
                        try {
                            await apiDelete(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/cerca-de`, {
                                cod_estado: h.cod_estado,
                                cod_municipio: h.cod_municipio,
                                cod_parroquia: h.cod_parroquia,
                                nombre_hito: h.nombre_hito,
                            });
                            ctx.showToast("Relación Cerca_De eliminada.", "success");
                            tableCtrl.reload();
                            openParadaRelationsModal(codTerminal);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });

                body.querySelector("#form-add-sirve").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const r = rutasList[Number(e.target.ruta_idx.value)];
                    try {
                        await apiPost(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/sirve-a`, {
                            cod_estado: r.cod_estado,
                            cod_municipio: r.cod_municipio,
                            nombre_ruta: r.nombre_ruta,
                        });
                        ctx.showToast("Ruta asociada en Sirve_A.", "success");
                        tableCtrl.reload();
                        openParadaRelationsModal(codTerminal);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-sirve]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        const r = JSON.parse(btn.dataset.delSirve);
                        try {
                            await apiDelete(`/api/m2/paradas/${encodeURIComponent(codTerminal)}/sirve-a`, {
                                cod_estado: r.cod_estado,
                                cod_municipio: r.cod_municipio,
                                nombre_ruta: r.nombre_ruta,
                            });
                            ctx.showToast("Relación Sirve_A eliminada.", "success");
                            tableCtrl.reload();
                            openParadaRelationsModal(codTerminal);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });
            },
        });
    }

    tableCtrl = createDataTable(container.querySelector("#m2-paradas-table"), {
        endpoint: "/api/m2/paradas",
        defaultSort: "cod_terminal",
        searchPlaceholder: "Buscar por código, nombre o modalidad...",
        filters: [
            {
                key: "cod_modo",
                label: "Modalidad",
                placeholder: "Modalidad: Todas",
                options: (aux.modos || []).map((m) => ({ value: m.cod_modo, label: m.nombre_modo })),
            },
            {
                key: "estado_disponibilidad",
                label: "Estado",
                placeholder: "Estado: Todos",
                options: ESTADOS_PARADA.map((e) => ({ value: e, label: e })),
            },
            {
                key: "nivel_min_accesibilidad",
                label: "Accesibilidad",
                placeholder: "Accesibilidad: Todas",
                options: [
                    { value: "5", label: "Nivel 5 (Máxima)" },
                    { value: "4", label: "Nivel >= 4 (Universal)" },
                    { value: "3", label: "Nivel >= 3" },
                ],
            },
            {
                key: "iluminacion_nocturna",
                label: "Iluminación",
                placeholder: "Iluminación: Todas",
                options: [
                    { value: "true", label: "Con iluminación nocturna" },
                    { value: "false", label: "Sin iluminación nocturna" },
                ],
            },
        ],
        columns: [
            { key: "cod_terminal", label: "Cód. Terminal", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold text-primary">${escapeHtml(r.cod_terminal)}</span>` },
            {
                key: "nombre_parada",
                label: "Parada / Modalidad",
                sortable: true,
                render: (r) => `<div class="font-medium text-gray-800">${escapeHtml(r.nombre_parada)}</div><div class="text-xs text-gray-500">${escapeHtml(r.modalidad)} · ${String(r.hora_apertura).slice(0, 5)}–${String(r.hora_cierre).slice(0, 5)}</div>`,
            },
            { key: "nivel_accesibilidad", label: "Accesibilidad", sortable: true, render: (r) => badgeAccesibilidad(r.nivel_accesibilidad) },
            { key: "frecuencia_min", label: "Frec.", sortable: true, render: (r) => `${r.frecuencia_min} min` },
            { key: "aforo_max", label: "Aforo", sortable: true, render: (r) => `${r.aforo_max} pax` },
            {
                key: "estado_disponibilidad",
                label: "Operatividad",
                sortable: true,
                render: (r) => `<div class="space-y-1">${badgeEstadoParada(r.estado_disponibilidad)}<div class="text-[11px] text-gray-500">Vía: ${escapeHtml(r.estado_via_adyacente)}</div></div>`,
            },
            {
                key: "iluminacion_nocturna",
                label: "Equip.",
                render: (r) =>
                    `<div class="text-xs space-x-1 text-gray-500">
                        <i title="Techo" class="fa-solid fa-umbrella ${r.techo ? "text-primary" : "opacity-20"}"></i>
                        <i title="Iluminación" class="fa-solid fa-lightbulb ${r.iluminacion_nocturna ? "text-amber-500" : "opacity-20"}"></i>
                        <i title="Vigilancia" class="fa-solid fa-shield ${r.vigilancia ? "text-emerald-600" : "opacity-20"}"></i>
                        <i title="Bicicletas" class="fa-solid fa-bicycle ${r.resguardo_bicicletas ? "text-blue-600" : "opacity-20"}"></i>
                    </div>`,
            },
        ],
        actions: [
            { label: "Relaciones (Adyacente / Cerca / Sirve)", icon: "fa-solid fa-diagram-project", className: "px-2 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50", onClick: (r) => openParadaRelationsModal(r.cod_terminal) },
            {
                label: "Editar",
                icon: "fa-solid fa-pen",
                visible: () => canEdit,
                onClick: async (r) => {
                    const det = await apiGet(`/api/m2/paradas/${encodeURIComponent(r.cod_terminal)}`);
                    openParadaModal(det);
                },
            },
            {
                label: "Eliminar",
                icon: "fa-solid fa-trash",
                className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                visible: () => canEdit,
                onClick: async (r) => {
                    if (!confirm(`¿Eliminar parada ${r.cod_terminal}?`)) return;
                    try {
                        await apiDelete(`/api/m2/paradas/${encodeURIComponent(r.cod_terminal)}`);
                        ctx.showToast(`Parada ${r.cod_terminal} eliminada.`, "success");
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                },
            },
        ],
    });

    const newParadaBtn = container.querySelector("#btn-m2-parada-new");
    newParadaBtn.classList.toggle("hidden", !canEdit);
    newParadaBtn.addEventListener("click", () => openParadaModal(null));
}

// ============================================================================
// 3. VISTA RUTAS E ITINERARIOS (RF-CRUD-07)
// ============================================================================

async function renderRutasView(container, ctx) {
    const perfil = getPerfil(ctx);
    const canCreateRuta = ["Admin", "Ente", "Visitante"].includes(perfil);
    const aux = await fetchAuxiliares();

    container.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 class="text-base font-bold text-gray-800">Catálogo de Rutas Turísticas y Secuenciación de Itinerarios</h3>
                    <p class="text-xs text-gray-500">Soporte de homonimias por municipio (<code>Ruta del Cacao</code>), especialización <code>Fija</code>/<code>Dinamica</code>, pasos continuos (<code>RR-M2-02</code>) y <code>tiempo_acumulado_min</code> dinámico.</p>
                </div>
                <button id="btn-m2-ruta-new" type="button"
                    class="px-4 py-2 bg-secondary text-white rounded-lg text-sm font-semibold hover:bg-emerald-600 shadow-sm">
                    <i class="fa-solid fa-plus mr-2"></i> Nueva Ruta
                </button>
            </div>
            <div id="m2-rutas-table"></div>
        </div>
    `;

    let tableCtrl = null;

    function openRutaModal(existing = null) {
        const isEdit = Boolean(existing);
        const selCats = new Set((existing?.categorias || []).map((c) => Number(c.id_categoria)));
        const selModos = new Set((existing?.modos_preferidos || []).map((m) => m.cod_modo));

        ctx.openModal({
            title: isEdit ? `Editar Ruta · ${existing.nombre_ruta}` : "Registrar Ruta Turística (SP_REGISTRAR_RUTA_COMPLETA)",
            wide: true,
            html: `
                <form id="form-m2-ruta" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Municipio de Origen *</label>
                            <select name="municipio_key" ${isEdit ? "disabled" : ""} class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${(aux.municipios || [])
                                    .map((m) => {
                                        const val = `${m.cod_estado}|${m.cod_municipio}`;
                                        const cur = existing ? `${existing.cod_estado}|${existing.cod_municipio}` : "DC|LIB";
                                        return `<option value="${escapeHtml(val)}" ${val === cur ? "selected" : ""}>${escapeHtml(m.nombre_estado)} > ${escapeHtml(m.nombre_municipio)} (${escapeHtml(m.cod_estado)}/${escapeHtml(m.cod_municipio)})</option>`;
                                    })
                                    .join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Nombre de la Ruta *</label>
                            <input name="nombre_ruta" required maxlength="150" ${isEdit ? "readonly" : ""}
                                value="${escapeHtml(existing?.nombre_ruta || "")}" placeholder="Ej. Ruta del Cacao"
                                class="w-full px-3 py-2 text-sm border rounded-lg ${isEdit ? "bg-gray-100" : ""}">
                        </div>
                    </div>

                    <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Tipo de Ruta *</label>
                            <select name="tipo_ruta" ${isEdit ? "disabled" : ""} class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                <option value="Fija" ${(existing?.tipo_ruta || "Fija") === "Fija" ? "selected" : ""}>Fija (Curada)</option>
                                <option value="Dinamica" ${existing?.tipo_ruta === "Dinamica" ? "selected" : ""}>Dinámica (Visitante)</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Duración Est. (min) *</label>
                            <input name="duracion_estimada" type="number" min="1" required value="${existing?.duracion_estimada ?? 60}" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Mejor Horario *</label>
                            <input name="mejor_horario_inicio" type="time" required value="${escapeHtml(String(existing?.mejor_horario_inicio || "09:00").slice(0, 5))}" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Dificultad *</label>
                            <select name="nivel_dificultad" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${DIFICULTADES.map((d) => `<option value="${d}" ${existing?.nivel_dificultad === d ? "selected" : ""}>${d}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Ámbito *</label>
                            <select name="ambito" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${AMBITOS.map((a) => `<option value="${a}" ${existing?.ambito === a ? "selected" : ""}>${a}</option>`).join("")}
                            </select>
                        </div>
                    </div>

                    <div id="wrap-curador" class="${(existing?.tipo_ruta || "Fija") === "Fija" ? "" : "hidden"}">
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Experto Curador (Ruta_Fija) *</label>
                        <input name="experto_curador" maxlength="120" value="${escapeHtml(existing?.experto_curador || "")}"
                            placeholder="Ej. Dra. Elena Vásquez" class="w-full px-3 py-2 text-sm border rounded-lg">
                    </div>

                    <div id="wrap-dinamica" class="${existing?.tipo_ruta === "Dinamica" ? "" : "hidden"} space-y-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Visitante Creador (Ruta_Dinamica) *</label>
                            <select name="id_usuario" ${isEdit ? "disabled" : ""} class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${(aux.visitantes || [])
                                    .map(
                                        (v) =>
                                            `<option value="${v.id_usuario}" ${existing?.id_usuario_creador === v.id_usuario ? "selected" : ""}>#${v.id_usuario} · ${escapeHtml(v.nombres)} ${escapeHtml(v.apellidos)} (${escapeHtml(v.doc_identidad)})</option>`
                                    )
                                    .join("")}
                            </select>
                        </div>
                        <div>
                            <p class="text-xs font-semibold text-gray-700 mb-1">Modos Preferidos (Prefiere_Modo)</p>
                            <div class="flex flex-wrap gap-3 p-2.5 border rounded-lg bg-gray-50">
                                ${(aux.modos || [])
                                    .map(
                                        (m) => `
                                    <label class="inline-flex items-center space-x-1.5 text-xs">
                                        <input type="checkbox" name="modos_preferidos" value="${escapeHtml(m.cod_modo)}" ${selModos.has(m.cod_modo) ? "checked" : ""}>
                                        <span>${escapeHtml(m.nombre_modo)}</span>
                                    </label>`
                                    )
                                    .join("")}
                            </div>
                        </div>
                    </div>

                    <div>
                        <p class="text-xs font-semibold text-gray-700 mb-1">Categorías Turísticas (Ruta_Categoria)</p>
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-2 p-2.5 border rounded-lg bg-gray-50">
                            ${(aux.categorias || [])
                                .map(
                                    (c) => `
                                <label class="inline-flex items-center space-x-1.5 text-xs">
                                    <input type="checkbox" name="categorias" value="${c.id_categoria}" ${selCats.has(Number(c.id_categoria)) ? "checked" : ""}>
                                    <span>${escapeHtml(c.nombre_categoria)}</span>
                                </label>`
                                )
                                .join("")}
                        </div>
                    </div>

                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-ruta" class="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-semibold">
                            ${isEdit ? "Guardar Cambios" : "Crear Ruta"}
                        </button>
                    </div>
                </form>
            `,
            onRender(body) {
                const tipoSel = body.querySelector('[name="tipo_ruta"]');
                const wrapCur = body.querySelector("#wrap-curador");
                const wrapDin = body.querySelector("#wrap-dinamica");
                const syncTipo = () => {
                    const isFija = tipoSel.value === "Fija";
                    wrapCur.classList.toggle("hidden", !isFija);
                    wrapDin.classList.toggle("hidden", isFija);
                };
                if (!isEdit && perfil === "Ente") {
                    tipoSel.value = "Fija";
                    const dinOpt = tipoSel.querySelector('option[value="Dinamica"]');
                    if (dinOpt) dinOpt.disabled = true;
                } else if (!isEdit && perfil === "Visitante") {
                    tipoSel.value = "Dinamica";
                    const fijaOpt = tipoSel.querySelector('option[value="Fija"]');
                    if (fijaOpt) fijaOpt.disabled = true;
                }
                syncTipo();
                tipoSel.addEventListener("change", syncTipo);
                body.querySelector("#btn-cancel-ruta").addEventListener("click", ctx.closeModal);
                body.querySelector("#form-m2-ruta").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const tipo = existing ? existing.tipo_ruta : String(fd.get("tipo_ruta"));
                    const categorias = fd.getAll("categorias").map(Number);
                    const modosPref = fd.getAll("modos_preferidos").map(String);
                    try {
                        if (isEdit) {
                            await apiPut(
                                "/api/m2/rutas",
                                {
                                    duracion_estimada: Number(fd.get("duracion_estimada")),
                                    mejor_horario_inicio: `${fd.get("mejor_horario_inicio")}:00`,
                                    nivel_dificultad: String(fd.get("nivel_dificultad")),
                                    ambito: String(fd.get("ambito")),
                                    experto_curador: tipo === "Fija" ? String(fd.get("experto_curador")).trim() : null,
                                    categorias,
                                    modos_preferidos: tipo === "Dinamica" ? modosPref : null,
                                },
                                {
                                    cod_estado: existing.cod_estado,
                                    cod_municipio: existing.cod_municipio,
                                    nombre_ruta: existing.nombre_ruta,
                                }
                            );
                            ctx.showToast("Ruta actualizada correctamente.", "success");
                        } else {
                            const [codEstado, codMun] = String(fd.get("municipio_key")).split("|");
                            await apiPost("/api/m2/rutas", {
                                cod_estado: codEstado,
                                cod_municipio: codMun,
                                nombre_ruta: String(fd.get("nombre_ruta")).trim(),
                                duracion_estimada: Number(fd.get("duracion_estimada")),
                                mejor_horario_inicio: `${fd.get("mejor_horario_inicio")}:00`,
                                nivel_dificultad: String(fd.get("nivel_dificultad")),
                                ambito: String(fd.get("ambito")),
                                tipo_ruta: tipo,
                                experto_curador: tipo === "Fija" ? String(fd.get("experto_curador")).trim() : null,
                                id_usuario: tipo === "Dinamica" ? Number(fd.get("id_usuario")) : null,
                                categorias,
                                modos_preferidos: tipo === "Dinamica" ? modosPref : [],
                            });
                            ctx.showToast("Ruta registrada vía SP_REGISTRAR_RUTA_COMPLETA.", "success");
                        }
                        ctx.closeModal();
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    }

    async function openItinerarioModal(codEstado, codMunicipio, nombreRuta) {
        const det = await apiGet("/api/m2/rutas/detalle", {
            cod_estado: codEstado,
            cod_municipio: codMunicipio,
            nombre_ruta: nombreRuta,
        });
        const nextPaso = (det.pasos?.length || 0) + 1;
        const puntosOptions = [
            ...(aux.paradas || []).map((p) => ({
                id: p.id_punto_itin,
                label: `[PARADA] ${p.nombre_parada} (${p.cod_terminal})`,
            })),
            ...(aux.hitos || []).map((h) => ({
                id: h.id_punto_itin,
                label: `[HITO] ${h.nombre_hito} (${h.cod_estado}/${h.cod_municipio})`,
            })),
        ];

        ctx.openModal({
            title: `Itinerario y Tramos · ${det.nombre_ruta} (${det.cod_estado}/${det.cod_municipio})`,
            wide: true,
            html: `
                <div class="space-y-5 text-sm">
                    <div class="flex flex-wrap gap-2 text-xs">
                        <span class="px-2.5 py-1 rounded-full bg-blue-100 text-primary font-semibold">${escapeHtml(det.tipo_ruta)}</span>
                        <span class="px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">${escapeHtml(det.origen_territorial)}</span>
                        <span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">${escapeHtml(det.nivel_dificultad)} · ${det.duracion_estimada} min</span>
                        ${det.experto_curador ? `<span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800">Curador: ${escapeHtml(det.experto_curador)}</span>` : ""}
                    </div>

                    <!-- Pasos secuenciales -->
                    <div class="border rounded-xl p-3.5 bg-gray-50/70 space-y-3">
                        <div class="flex justify-between items-center">
                            <h4 class="text-xs font-bold uppercase text-gray-700">Secuencia de Pasos (Itinerario_Paso + tiempo_acumulado_min)</h4>
                        </div>
                        <div class="space-y-1.5">
                            ${
                                det.pasos.length
                                    ? det.pasos
                                          .map(
                                              (p) => `
                                        <div class="flex items-center justify-between bg-white px-3 py-2 rounded-lg border text-xs">
                                            <div class="flex items-center space-x-2.5">
                                                <span class="w-6 h-6 rounded-full bg-primary text-white flex items-center justify-center font-bold">${p.nro_paso}</span>
                                                <div>
                                                    <div class="font-semibold text-gray-800">${escapeHtml(p.nombre_punto)}</div>
                                                    <div class="text-gray-500">${escapeHtml(p.tipo_punto)} · +${p.tiempo_desde_anterior_min} min · <strong class="text-primary">Acumulado: ${p.tiempo_acumulado_min} min</strong></div>
                                                </div>
                                            </div>
                                            <button type="button" data-del-paso="${p.nro_paso}" class="text-red-600 hover:underline">Eliminar</button>
                                        </div>`
                                          )
                                          .join("")
                                    : '<p class="text-xs text-gray-400 italic">Sin pasos registrados aún.</p>'
                            }
                        </div>
                        <form id="form-add-paso" class="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t">
                            <input name="nro_paso" type="number" min="1" value="${nextPaso}" class="md:col-span-2 text-xs border rounded-lg px-2 py-1.5" title="Nro Paso">
                            <input name="tiempo_desde_anterior_min" type="number" min="0" value="${nextPaso === 1 ? 0 : 15}" class="md:col-span-2 text-xs border rounded-lg px-2 py-1.5" title="Min desde anterior">
                            <select name="id_punto_itin" class="md:col-span-6 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${puntosOptions.map((o) => `<option value="${o.id}">${escapeHtml(o.label)}</option>`).join("")}
                            </select>
                            <button class="md:col-span-2 px-3 py-1.5 text-xs bg-primary text-white rounded-lg font-medium">Agregar Paso</button>
                        </form>
                    </div>

                    <!-- Tramos recorridos -->
                    <div class="border rounded-xl p-3.5 bg-gray-50/70 space-y-2">
                        <h4 class="text-xs font-bold uppercase text-gray-700">Tramos Viales Recorridos (Recorre_Tramo)</h4>
                        <div class="space-y-1">
                            ${
                                det.tramos_recorridos.length
                                    ? det.tramos_recorridos
                                          .map(
                                              (t) => `
                                        <div class="flex items-center justify-between bg-white px-3 py-1.5 rounded border text-xs">
                                            <span>Paso #${t.nro_paso} (orden ${t.orden_tramo}) → <strong>${escapeHtml(t.cod_via)}</strong> ${escapeHtml(t.nombre_via)} · ${badgePendiente(t.pendiente_pct)}</span>
                                            <button type="button" data-del-rt="${t.nro_paso}|${escapeHtml(t.cod_via)}" class="text-red-600 hover:underline">Quitar</button>
                                        </div>`
                                          )
                                          .join("")
                                    : '<p class="text-xs text-gray-400 italic">Sin tramos asociados.</p>'
                            }
                        </div>
                        <form id="form-add-rt" class="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t">
                            <input name="nro_paso" type="number" min="1" value="${Math.max(1, det.pasos.length)}" class="md:col-span-2 text-xs border rounded-lg px-2 py-1.5" placeholder="Paso">
                            <input name="orden_tramo" type="number" min="1" value="1" class="md:col-span-2 text-xs border rounded-lg px-2 py-1.5" placeholder="Orden">
                            <select name="cod_via" class="md:col-span-6 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${(aux.tramos || []).map((t) => `<option value="${escapeHtml(t.cod_via)}">${escapeHtml(t.cod_via)} — ${escapeHtml(t.nombre_via)}</option>`).join("")}
                            </select>
                            <button class="md:col-span-2 px-3 py-1.5 text-xs bg-secondary text-white rounded-lg font-medium">Asignar Vía</button>
                        </form>
                    </div>
                </div>
            `,
            onRender(body) {
                if (!canManageRuta(det, ctx)) {
                    body.querySelectorAll("form, [data-del-paso], [data-del-rt]").forEach((el) => el.classList.add("hidden"));
                    return;
                }
                body.querySelector("#form-add-paso").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    try {
                        await apiPost("/api/m2/rutas/pasos", {
                            cod_estado: codEstado,
                            cod_municipio: codMunicipio,
                            nombre_ruta: nombreRuta,
                            nro_paso: Number(e.target.nro_paso.value),
                            tiempo_desde_anterior_min: Number(e.target.tiempo_desde_anterior_min.value),
                            id_punto_itin: Number(e.target.id_punto_itin.value),
                        });
                        ctx.showToast("Paso agregado al itinerario.", "success");
                        tableCtrl.reload();
                        openItinerarioModal(codEstado, codMunicipio, nombreRuta);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-paso]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        try {
                            await apiDelete("/api/m2/rutas/pasos", {
                                cod_estado: codEstado,
                                cod_municipio: codMunicipio,
                                nombre_ruta: nombreRuta,
                                nro_paso: Number(btn.dataset.delPaso),
                            });
                            ctx.showToast("Paso eliminado.", "success");
                            tableCtrl.reload();
                            openItinerarioModal(codEstado, codMunicipio, nombreRuta);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });

                body.querySelector("#form-add-rt").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    try {
                        await apiPost("/api/m2/rutas/recorre-tramo", {
                            cod_estado: codEstado,
                            cod_municipio: codMunicipio,
                            nombre_ruta: nombreRuta,
                            nro_paso: Number(e.target.nro_paso.value),
                            orden_tramo: Number(e.target.orden_tramo.value),
                            cod_via: e.target.cod_via.value,
                        });
                        ctx.showToast("Tramo asignado al paso.", "success");
                        openItinerarioModal(codEstado, codMunicipio, nombreRuta);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-rt]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        const [nroPaso, codVia] = btn.dataset.delRt.split("|");
                        try {
                            await apiDelete("/api/m2/rutas/recorre-tramo", {
                                cod_estado: codEstado,
                                cod_municipio: codMunicipio,
                                nombre_ruta: nombreRuta,
                                nro_paso: Number(nroPaso),
                                cod_via: codVia,
                            });
                            ctx.showToast("Tramo removido.", "success");
                            openItinerarioModal(codEstado, codMunicipio, nombreRuta);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });
            },
        });
    }

    tableCtrl = createDataTable(container.querySelector("#m2-rutas-table"), {
        endpoint: "/api/m2/rutas",
        defaultSort: "nombre_ruta",
        searchPlaceholder: "Buscar ruta, estado o municipio...",
        quickButtons: [
            { label: "Homónimas: Ruta del Cacao", q: "Ruta del Cacao" },
            { label: "Solo Fijas", filters: { tipo_ruta: "Fija" } },
            { label: "Solo Dinámicas", filters: { tipo_ruta: "Dinamica" } },
        ],
        filters: [
            {
                key: "tipo_ruta",
                label: "Tipo",
                placeholder: "Tipo: Todas",
                options: [
                    { value: "Fija", label: "Fija" },
                    { value: "Dinamica", label: "Dinámica" },
                ],
            },
            {
                key: "nivel_dificultad",
                label: "Dificultad",
                placeholder: "Dificultad: Todas",
                options: DIFICULTADES.map((d) => ({ value: d, label: d })),
            },
            {
                key: "ambito",
                label: "Ámbito",
                placeholder: "Ámbito: Todos",
                options: AMBITOS.map((a) => ({ value: a, label: a })),
            },
        ],
        columns: [
            {
                key: "nombre_ruta",
                label: "Ruta Turística",
                sortable: true,
                render: (r) => `<div class="font-semibold text-gray-800">${escapeHtml(r.nombre_ruta)}</div><div class="text-xs text-gray-500">${escapeHtml(r.origen_territorial)}</div>`,
            },
            {
                key: "tipo_ruta",
                label: "Tipo",
                sortable: true,
                render: (r) =>
                    `<span class="px-2 py-0.5 rounded-full text-xs font-medium border ${
                        r.tipo_ruta === "Fija" ? "bg-blue-50 text-primary border-blue-200" : "bg-purple-50 text-purple-700 border-purple-200"
                    }">${escapeHtml(r.tipo_ruta)}</span>`,
            },
            { key: "duracion_estimada", label: "Duración Est.", sortable: true, render: (r) => `${r.duracion_estimada} min` },
            { key: "nivel_dificultad", label: "Dificultad", sortable: true },
            { key: "total_pasos", label: "Pasos / Paradas", sortable: true, render: (r) => `<span class="text-xs">${r.total_pasos} pasos · ${r.total_paradas_servidas} paradas</span>` },
            { key: "categorias_lista", label: "Categorías", render: (r) => `<span class="text-xs text-gray-600">${escapeHtml(r.categorias_lista)}</span>` },
        ],
        actions: [
            { label: "Itinerario y Tramos", icon: "fa-solid fa-list-ol", className: "px-2 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50", onClick: (r) => openItinerarioModal(r.cod_estado, r.cod_municipio, r.nombre_ruta) },
            {
                label: "Editar",
                icon: "fa-solid fa-pen",
                visible: (r) => canManageRuta(r, ctx),
                onClick: async (r) => {
                    const det = await apiGet("/api/m2/rutas/detalle", {
                        cod_estado: r.cod_estado,
                        cod_municipio: r.cod_municipio,
                        nombre_ruta: r.nombre_ruta,
                    });
                    openRutaModal(det);
                },
            },
            {
                label: "Eliminar",
                icon: "fa-solid fa-trash",
                className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                visible: (r) => canManageRuta(r, ctx),
                onClick: async (r) => {
                    if (!confirm(`¿Eliminar ruta "${r.nombre_ruta}" (${r.cod_estado}/${r.cod_municipio})?`)) return;
                    try {
                        await apiDelete("/api/m2/rutas", {
                            cod_estado: r.cod_estado,
                            cod_municipio: r.cod_municipio,
                            nombre_ruta: r.nombre_ruta,
                        });
                        ctx.showToast("Ruta eliminada.", "success");
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                },
            },
        ],
    });

    const newRutaBtn = container.querySelector("#btn-m2-ruta-new");
    newRutaBtn.classList.toggle("hidden", !canCreateRuta);
    newRutaBtn.addEventListener("click", () => openRutaModal(null));
}

// ============================================================================
// 4. VISTA HISTORIALES DE RECORRIDO (RF-CRUD-08)
// ============================================================================

async function renderHistorialesView(container, ctx) {
    const perfil = getPerfil(ctx);
    const canCreateHist = ["Admin", "Visitante"].includes(perfil);
    const canEditHist = (r) => perfil === "Admin" || (perfil === "Visitante" && Number(r?.id_usuario) === Number(ctx?.profile?.id_usuario));
    const [aux, rutasRes] = await Promise.all([fetchAuxiliares(), apiGet("/api/m2/rutas", { page_size: 100 })]);
    const rutasList = rutasRes.items || [];

    container.innerHTML = `
        <div class="space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h3 class="text-base font-bold text-gray-800">Historiales de Recorrido y Progreso Cronológico</h3>
                    <p class="text-xs text-gray-500">Atributo derivado <code>duracion_real</code> en minutos (<code>VW_M2_HISTORIAL_RECORRIDO_DETALLE</code>) y validación paso a paso mediante <code>TG_VALIDAR_HISTORIAL_PASO</code>.</p>
                </div>
                <button id="btn-m2-hist-new" type="button"
                    class="px-4 py-2 bg-secondary text-white rounded-lg text-sm font-semibold hover:bg-emerald-600 shadow-sm">
                    <i class="fa-solid fa-plus mr-2"></i> Iniciar Recorrido
                </button>
            </div>
            <div id="m2-historiales-table"></div>
        </div>
    `;

    let tableCtrl = null;

    function openCreateHistorialModal() {
        ctx.openModal({
            title: "Registrar Nuevo Historial de Recorrido",
            html: `
                <form id="form-m2-hist" class="space-y-4">
                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Ruta Turística *</label>
                        <select name="ruta_idx" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                            ${rutasList.map((r, i) => `<option value="${i}">${escapeHtml(r.nombre_ruta)} (${escapeHtml(r.cod_estado)}/${escapeHtml(r.cod_municipio)})</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Visitante *</label>
                        <select name="id_usuario" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                            ${(aux.visitantes || []).map((v) => `<option value="${v.id_usuario}">#${v.id_usuario} · ${escapeHtml(v.nombres)} ${escapeHtml(v.apellidos)}</option>`).join("")}
                        </select>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Inicio *</label>
                            <input name="fecha_hora_inicio" type="datetime-local" required value="2026-12-02T09:00" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Fin (opcional si está en curso)</label>
                            <input name="fecha_hora_fin" type="datetime-local" class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                    </div>
                    <label class="inline-flex items-center space-x-2 text-sm">
                        <input type="checkbox" name="completado">
                        <span>Marcar como completado</span>
                    </label>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-h-cancel" class="px-4 py-2 text-sm border rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-semibold">Guardar</button>
                    </div>
                </form>
            `,
            onRender(body) {
                body.querySelector("#btn-h-cancel").addEventListener("click", ctx.closeModal);
                body.querySelector("#form-m2-hist").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const ruta = rutasList[Number(fd.get("ruta_idx"))];
                    const finVal = String(fd.get("fecha_hora_fin") || "").trim();
                    try {
                        await apiPost("/api/m2/historiales", {
                            fecha_hora_inicio: `${fd.get("fecha_hora_inicio")}:00`,
                            fecha_hora_fin: finVal ? `${finVal}:00` : null,
                            completado: e.target.querySelector('[name="completado"]').checked,
                            cod_estado: ruta.cod_estado,
                            cod_municipio: ruta.cod_municipio,
                            nombre_ruta: ruta.nombre_ruta,
                            id_usuario: Number(fd.get("id_usuario")),
                        });
                        ctx.showToast("Historial de recorrido creado.", "success");
                        ctx.closeModal();
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    }

    async function openHistorialDetailModal(idRecorrido) {
        const det = await apiGet(`/api/m2/historiales/${idRecorrido}`);
        const rutaDet = await apiGet("/api/m2/rutas/detalle", {
            cod_estado: det.cod_estado,
            cod_municipio: det.cod_municipio,
            nombre_ruta: det.nombre_ruta,
        });
        const nextStepNum = (det.pasos?.length || 0) + 1;
        const expectedStep = (rutaDet.pasos || []).find((p) => p.nro_paso === nextStepNum);

        ctx.openModal({
            title: `Recorrido #${det.id_recorrido} · ${det.nombre_ruta}`,
            wide: true,
            html: `
                <div class="space-y-4 text-sm">
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
                        <div class="p-2.5 bg-gray-50 rounded-lg border"><p class="text-gray-500">Inicio</p><p class="font-semibold">${fmtDateTime(det.fecha_hora_inicio)}</p></div>
                        <div class="p-2.5 bg-gray-50 rounded-lg border"><p class="text-gray-500">Fin</p><p class="font-semibold">${fmtDateTime(det.fecha_hora_fin)}</p></div>
                        <div class="p-2.5 bg-blue-50 rounded-lg border border-blue-200"><p class="text-blue-700">Duración Real (Derivado)</p><p class="font-bold text-primary">${det.duracion_real !== null ? `${det.duracion_real} min` : "En curso"}</p></div>
                        <div class="p-2.5 bg-gray-50 rounded-lg border"><p class="text-gray-500">Estado</p><p class="font-semibold">${det.completado ? "✅ Completado" : "⏳ En progreso"}</p></div>
                    </div>

                    <form id="form-upd-hist" class="flex flex-wrap items-end gap-3 p-3 border rounded-xl bg-gray-50">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Fecha/Hora Fin</label>
                            <input name="fecha_hora_fin" type="datetime-local" value="${toInputDateTime(det.fecha_hora_fin)}" class="px-2.5 py-1.5 text-xs border rounded-lg bg-white">
                        </div>
                        <label class="inline-flex items-center space-x-2 text-xs pb-2">
                            <input type="checkbox" name="completado" ${det.completado ? "checked" : ""}>
                            <span>Completado</span>
                        </label>
                        <button class="px-3 py-1.5 text-xs bg-primary text-white rounded-lg font-medium">Actualizar Cierre</button>
                    </form>

                    <div class="border rounded-xl p-3.5 space-y-2">
                        <h4 class="text-xs font-bold uppercase text-gray-700">Pasos Registrados (Historial_Paso · TG_VALIDAR_HISTORIAL_PASO)</h4>
                        <div class="space-y-1.5">
                            ${
                                det.pasos.length
                                    ? det.pasos
                                          .map(
                                              (p) => `
                                        <div class="flex items-center justify-between bg-gray-50 px-3 py-2 rounded border text-xs">
                                            <span><strong>Paso #${p.nro_paso}</strong> · ${escapeHtml(p.nombre_punto)} (${escapeHtml(p.tipo_punto)}) · Llegada: ${fmtDateTime(p.fecha_hora_llegada)}</span>
                                            <button type="button" data-del-hp="${p.nro_paso}" class="text-red-600 hover:underline">Quitar</button>
                                        </div>`
                                          )
                                          .join("")
                                    : '<p class="text-xs text-gray-400 italic">Sin llegadas registradas aún.</p>'
                            }
                        </div>
                        <form id="form-add-hp" class="grid grid-cols-1 md:grid-cols-12 gap-2 pt-2 border-t">
                            <input name="nro_paso" type="number" min="1" value="${nextStepNum}" class="md:col-span-2 text-xs border rounded-lg px-2 py-1.5">
                            <input name="fecha_hora_llegada" type="datetime-local" required value="${toInputDateTime(det.fecha_hora_inicio)}" class="md:col-span-4 text-xs border rounded-lg px-2 py-1.5">
                            <select name="id_punto_itin" class="md:col-span-4 text-xs border rounded-lg px-2 py-1.5 bg-white">
                                ${(rutaDet.pasos || [])
                                    .map(
                                        (p) =>
                                            `<option value="${p.id_punto_itin}" ${expectedStep && expectedStep.id_punto_itin === p.id_punto_itin ? "selected" : ""}>Paso ${p.nro_paso}: ${escapeHtml(p.nombre_punto)}</option>`
                                    )
                                    .join("")}
                            </select>
                            <button class="md:col-span-2 px-3 py-1.5 text-xs bg-secondary text-white rounded-lg font-medium">Registrar Paso</button>
                        </form>
                    </div>
                </div>
            `,
            onRender(body) {
                if (!canEditHist(det)) {
                    body.querySelectorAll("form, [data-del-hp]").forEach((el) => el.classList.add("hidden"));
                    return;
                }
                body.querySelector("#form-upd-hist").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const finVal = e.target.fecha_hora_fin.value;
                    try {
                        await apiPut(`/api/m2/historiales/${idRecorrido}`, {
                            fecha_hora_fin: finVal ? `${finVal}:00` : null,
                            completado: e.target.completado.checked,
                        });
                        ctx.showToast("Historial actualizado.", "success");
                        tableCtrl.reload();
                        openHistorialDetailModal(idRecorrido);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelector("#form-add-hp").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    try {
                        await apiPost(`/api/m2/historiales/${idRecorrido}/pasos`, {
                            nro_paso: Number(e.target.nro_paso.value),
                            fecha_hora_llegada: `${e.target.fecha_hora_llegada.value}:00`,
                            id_punto_itin: Number(e.target.id_punto_itin.value),
                        });
                        ctx.showToast("Llegada de paso registrada.", "success");
                        tableCtrl.reload();
                        openHistorialDetailModal(idRecorrido);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });

                body.querySelectorAll("[data-del-hp]").forEach((btn) => {
                    btn.addEventListener("click", async () => {
                        try {
                            await apiDelete(`/api/m2/historiales/${idRecorrido}/pasos/${btn.dataset.delHp}`);
                            ctx.showToast("Paso eliminado del historial.", "success");
                            tableCtrl.reload();
                            openHistorialDetailModal(idRecorrido);
                        } catch (err) {
                            ctx.showToast(err.message, "error");
                        }
                    });
                });
            },
        });
    }

    tableCtrl = createDataTable(container.querySelector("#m2-historiales-table"), {
        endpoint: "/api/m2/historiales",
        defaultSort: "fecha_hora_inicio",
        defaultDir: "desc",
        searchPlaceholder: "Buscar por ruta, estado o municipio...",
        filters: [
            {
                key: "completado",
                label: "Estado",
                placeholder: "Estado: Todos",
                options: [
                    { value: "true", label: "Completados" },
                    { value: "false", label: "En curso" },
                ],
            },
        ],
        columns: [
            { key: "id_recorrido", label: "ID", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold">#${r.id_recorrido}</span>` },
            { key: "nombre_ruta", label: "Ruta", sortable: true, render: (r) => `<div class="font-medium text-gray-800">${escapeHtml(r.nombre_ruta)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_estado)} · Visitante #${r.id_usuario}</div>` },
            { key: "fecha_hora_inicio", label: "Inicio", sortable: true, render: (r) => `<span class="text-xs">${fmtDateTime(r.fecha_hora_inicio)}</span>` },
            { key: "duracion_real", label: "Duración Real", sortable: true, render: (r) => (r.duracion_real !== null ? `<span class="font-semibold text-primary">${r.duracion_real} min</span>` : '<span class="text-xs text-amber-600 font-medium">En curso</span>') },
            { key: "completado", label: "Estado", sortable: true, render: (r) => (r.completado ? '<span class="px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800">Completado</span>' : '<span class="px-2 py-0.5 rounded-full text-xs bg-amber-100 text-amber-800">En progreso</span>') },
            { key: "total_pasos_registrados", label: "Pasos", render: (r) => `${r.total_pasos_registrados} registrados` },
        ],
        actions: [
            { label: "Pasos y Cierre", icon: "fa-solid fa-shoe-prints", className: "px-2 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50", onClick: (r) => openHistorialDetailModal(r.id_recorrido) },
            {
                label: "Eliminar",
                icon: "fa-solid fa-trash",
                className: "px-2 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                visible: (r) => canEditHist(r),
                onClick: async (r) => {
                    if (!confirm(`¿Eliminar historial #${r.id_recorrido}?`)) return;
                    try {
                        await apiDelete(`/api/m2/historiales/${r.id_recorrido}`);
                        ctx.showToast("Historial eliminado.", "success");
                        tableCtrl.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                },
            },
        ],
    });

    const newHistBtn = container.querySelector("#btn-m2-hist-new");
    newHistBtn.classList.toggle("hidden", !canCreateHist);
    newHistBtn.addEventListener("click", openCreateHistorialModal);
}

// ============================================================================
// 5. VALOR AGREGADO RF-VA-02: MOTOR DE RECOMENDACIÓN Y RUTEO INCLUSIVO
// ============================================================================

async function renderRuteoInclusivoView(container, ctx) {
    const aux = await fetchAuxiliares();

    container.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div class="lg:col-span-5 bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4">
                <div class="flex items-center space-x-3 pb-3 border-b">
                    <div class="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center text-lg">
                        <i class="fa-solid fa-wheelchair-move"></i>
                    </div>
                    <div>
                        <h3 class="font-bold text-gray-800">Motor de Ruteo Inclusivo (RF-VA-02)</h3>
                        <p class="text-xs text-gray-500">Ejecuta <code>SP_GENERAR_RUTA_ACCESIBLE</code> en PostgreSQL</p>
                    </div>
                </div>

                <form id="form-m2-va2" class="space-y-3.5 text-sm">
                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Municipio Destino *</label>
                        <select name="municipio_key" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                            ${(aux.municipios || [])
                                .map((m) => {
                                    const val = `${m.cod_estado}|${m.cod_municipio}`;
                                    return `<option value="${escapeHtml(val)}" ${val === "DC|LIB" ? "selected" : ""}>${escapeHtml(m.nombre_estado)} > ${escapeHtml(m.nombre_municipio)}</option>`;
                                })
                                .join("")}
                        </select>
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Nombre de la Nueva Ruta Dinámica *</label>
                        <input name="nombre_ruta" required maxlength="150" value="Mi Recorrido Inclusivo Caracas" class="w-full px-3 py-2 text-sm border rounded-lg">
                    </div>

                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Visitante *</label>
                            <select name="id_usuario" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                                ${(aux.visitantes || []).map((v) => `<option value="${v.id_usuario}">#${v.id_usuario} · ${escapeHtml(v.nombres)} ${escapeHtml(v.apellidos)}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Hora de Inicio *</label>
                            <input name="hora_inicio" type="time" value="09:00" required class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                    </div>

                    <div class="grid grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Ventana (min)</label>
                            <input name="ventana_min" type="number" min="20" max="720" value="120" required class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Accesib. Mín</label>
                            <select name="nivel_min_accesibilidad" class="w-full px-2.5 py-2 text-sm border rounded-lg bg-white">
                                <option value="5">Nivel 5</option>
                                <option value="4" selected>Nivel 4+</option>
                                <option value="3">Nivel 3+</option>
                                <option value="0">Cualquiera</option>
                            </select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-700 mb-1">Pend. Máx (%)</label>
                            <input name="pendiente_max_pct" type="number" step="0.5" min="1" max="30" value="8.0" required class="w-full px-3 py-2 text-sm border rounded-lg">
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-gray-700 mb-1">Máximo de Hitos a Secuenciar</label>
                        <input name="max_hitos" type="number" min="1" max="10" value="4" required class="w-full px-3 py-2 text-sm border rounded-lg">
                    </div>

                    <div>
                        <p class="text-xs font-semibold text-gray-700 mb-1">Modos de Transporte Preferidos (opcional)</p>
                        <div class="grid grid-cols-2 gap-1.5 p-2.5 border rounded-lg bg-gray-50">
                            ${(aux.modos || [])
                                .map(
                                    (m) => `
                                <label class="inline-flex items-center space-x-1.5 text-xs">
                                    <input type="checkbox" name="modos_preferidos" value="${escapeHtml(m.cod_modo)}">
                                    <span>${escapeHtml(m.nombre_modo)}</span>
                                </label>`
                                )
                                .join("")}
                        </div>
                    </div>

                    <button type="submit" class="w-full py-2.5 bg-secondary text-white rounded-lg font-semibold hover:bg-emerald-600 shadow-sm">
                        <i class="fa-solid fa-wand-magic-sparkles mr-2"></i> Generar Ruta Dinámica Inclusiva
                    </button>
                </form>
            </div>

            <div id="m2-va2-result" class="lg:col-span-7 bg-white rounded-xl shadow-sm border border-gray-200 p-6">
                <div class="h-full flex flex-col items-center justify-center text-center text-gray-400 py-12">
                    <i class="fa-solid fa-route text-4xl mb-3 text-gray-300"></i>
                    <p class="text-sm font-medium text-gray-600">Configura el perfil de accesibilidad y pulsa Generar</p>
                    <p class="text-xs max-w-md mt-1">El procedimiento almacenado filtrará automáticamente tramos con cierre total o pendientes mayores al umbral y seleccionará paradas operativas con mayor accesibilidad y frecuencia.</p>
                </div>
            </div>
        </div>
    `;

    const resultEl = container.querySelector("#m2-va2-result");
    container.querySelector("#form-m2-va2").addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const [codEstado, codMunicipio] = String(fd.get("municipio_key")).split("|");
        const modos = fd.getAll("modos_preferidos").map(String);
        const payload = {
            cod_estado: codEstado,
            cod_municipio: codMunicipio,
            nombre_ruta: String(fd.get("nombre_ruta")).trim(),
            id_usuario: Number(fd.get("id_usuario")),
            ventana_min: Number(fd.get("ventana_min")),
            nivel_min_accesibilidad: Number(fd.get("nivel_min_accesibilidad")),
            pendiente_max_pct: Number(fd.get("pendiente_max_pct")),
            hora_inicio: `${fd.get("hora_inicio")}:00`,
            modos_preferidos: modos.length ? modos : null,
            max_hitos: Number(fd.get("max_hitos")),
        };

        resultEl.innerHTML = '<div class="py-12 text-center text-gray-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Calculando ruta accesible en PostgreSQL...</div>';
        try {
            const res = await apiPost("/api/m2/ruteo-inclusivo/generar", payload);
            const r = res.ruta;
            ctx.showToast(`Ruta "${r.nombre_ruta}" generada con ${res.total_pasos} pasos (${res.duracion_calculada_min} min).`, "success");
            resultEl.innerHTML = `
                <div class="space-y-4">
                    <div class="flex items-start justify-between border-b pb-3">
                        <div>
                            <span class="px-2 py-0.5 rounded-full text-xs bg-emerald-100 text-emerald-800 font-semibold">Ruta Dinámica Generada</span>
                            <h4 class="text-lg font-bold text-gray-800 mt-1">${escapeHtml(r.nombre_ruta)}</h4>
                            <p class="text-xs text-gray-500">${escapeHtml(r.origen_territorial)} · Duración real calculada: <strong>${res.duracion_calculada_min} min</strong> · ${res.total_pasos} pasos</p>
                        </div>
                        <button id="btn-va2-delete-gen" type="button" class="px-3 py-1.5 text-xs rounded-lg border border-red-200 text-red-600 hover:bg-red-50">
                            <i class="fa-solid fa-trash mr-1"></i> Descartar prueba
                        </button>
                    </div>

                    <div class="space-y-2">
                        <p class="text-xs font-bold uppercase text-gray-600">Itinerario Secuenciado (Sin Interrupciones Físicas)</p>
                        ${(r.pasos || [])
                            .map(
                                (p) => `
                            <div class="flex items-center space-x-3 p-3 rounded-lg border ${p.tipo_punto === "Parada Transporte" ? "bg-blue-50/60 border-blue-200" : "bg-emerald-50/50 border-emerald-200"}">
                                <span class="w-7 h-7 rounded-full ${p.tipo_punto === "Parada Transporte" ? "bg-primary" : "bg-secondary"} text-white text-xs font-bold flex items-center justify-center shrink-0">${p.nro_paso}</span>
                                <div class="flex-1">
                                    <div class="font-semibold text-sm text-gray-800">${escapeHtml(p.nombre_punto)}</div>
                                    <div class="text-xs text-gray-600">${escapeHtml(p.tipo_punto)} ${p.modalidad_parada ? `· ${escapeHtml(p.modalidad_parada)}` : ""} · +${p.tiempo_desde_anterior_min} min (Acumulado: <strong>${p.tiempo_acumulado_min} min</strong>)</div>
                                </div>
                            </div>`
                            )
                            .join("")}
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                        <div class="p-3 bg-gray-50 rounded-lg border text-xs">
                            <p class="font-bold text-gray-700 mb-1.5">Tramos Viales Validados (${r.tramos_recorridos.length})</p>
                            ${r.tramos_recorridos.map((t) => `<div class="py-0.5">${escapeHtml(t.cod_via)} · ${escapeHtml(t.nombre_via)} (${t.pendiente_pct}%)</div>`).join("")}
                        </div>
                        <div class="p-3 bg-gray-50 rounded-lg border text-xs">
                            <p class="font-bold text-gray-700 mb-1.5">Paradas Servidas (Sirve_A · ${r.paradas_servidas.length})</p>
                            ${r.paradas_servidas.map((p) => `<div class="py-0.5">${escapeHtml(p.cod_terminal)} · ${escapeHtml(p.nombre_parada)} (Nivel ${p.nivel_accesibilidad}/5)</div>`).join("")}
                        </div>
                    </div>
                </div>
            `;
            resultEl.querySelector("#btn-va2-delete-gen").addEventListener("click", async () => {
                try {
                    await apiDelete("/api/m2/rutas", {
                        cod_estado: r.cod_estado,
                        cod_municipio: r.cod_municipio,
                        nombre_ruta: r.nombre_ruta,
                    });
                    ctx.showToast("Ruta generada eliminada.", "info");
                    resultEl.innerHTML = '<div class="py-12 text-center text-gray-400 text-sm">Ruta descartada. Puedes generar una nueva trayectoria.</div>';
                } catch (err) {
                    ctx.showToast(err.message, "error");
                }
            });
        } catch (err) {
            ctx.showToast(err.message, "error");
            resultEl.innerHTML = `<div class="p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"><i class="fa-solid fa-triangle-exclamation mr-2"></i>${escapeHtml(err.message)}</div>`;
        }
    });
}

// ============================================================================
// 6. REPORTES ESTRATÉGICOS Y CONSULTAS COMPLEJAS M2
// ============================================================================

async function renderReportesView(container, ctx) {
    const canSeeReport = ["Admin", "Ente"].includes(getPerfil(ctx));
    const aux = await fetchAuxiliares();

    container.innerHTML = `
        <div class="space-y-6">
            ${
                canSeeReport
                    ? `
            <!-- Reporte Estratégico M2 -->
            <section class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 class="text-base font-bold text-gray-800">Reporte Estratégico M2: Matriz de Conectividad y Aforo de Transbordos</h3>
                        <p class="text-xs text-gray-500">Fuente: <code>VW_M2_CONECTIVIDAD_AFORO_TRANSBORDOS</code> (equivalente web del reporte Jaspersoft)</p>
                    </div>
                    <div class="flex items-center space-x-2 no-print">
                        <button id="btn-m2-csv" type="button" class="px-3.5 py-2 bg-secondary text-white rounded-lg text-xs font-semibold hover:bg-emerald-600">
                            <i class="fa-solid fa-file-csv mr-1.5"></i> Exportar CSV
                        </button>
                        <button id="btn-m2-print" type="button" class="px-3.5 py-2 bg-primary text-white rounded-lg text-xs font-semibold hover:bg-blue-800">
                            <i class="fa-solid fa-print mr-1.5"></i> Imprimir / PDF
                        </button>
                    </div>
                </div>

                <div id="m2-rep-kpis" class="grid grid-cols-2 md:grid-cols-5 gap-3"></div>
                <div id="m2-rep-table"></div>
            </section>`
                    : `
            <div class="p-4 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-800">
                <i class="fa-solid fa-lock mr-1.5"></i>
                El <strong>Reporte Estratégico de Conectividad y Aforo M2</strong> está reservado a perfiles <strong>Ente Público</strong> y <strong>Administración</strong>. Puedes utilizar libremente las consultas complejas de Transbordo 5 km y Movilidad Accesible.
            </div>`
            }

            <!-- Consultas Complejas M2 -->
            <section class="grid grid-cols-1 lg:grid-cols-2 gap-6 no-print">
                <!-- Consulta de Transbordo 5 km -->
                <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-4">
                    <div>
                        <h4 class="font-bold text-gray-800 text-sm"><i class="fa-solid fa-tower-broadcast text-primary mr-1.5"></i> Consulta de Transbordo (Radio 5 km)</h4>
                        <p class="text-xs text-gray-500">Invoca <code>FN_PARADAS_TRANSBORDO_5KM</code> (paradas activas, con iluminación nocturna y sin vías en cierre total).</p>
                    </div>
                    <form id="form-q-transbordo" class="flex flex-wrap gap-2">
                        <select name="hito_idx" class="flex-1 text-xs border rounded-lg px-2.5 py-2 bg-white">
                            ${(aux.hitos || [])
                                .map((h, i) => `<option value="${i}">${escapeHtml(h.nombre_hito)} (${escapeHtml(h.cod_estado)}/${escapeHtml(h.cod_municipio)})</option>`)
                                .join("")}
                        </select>
                        <input name="radio_max_m" type="number" min="100" step="100" value="5000" class="w-24 text-xs border rounded-lg px-2.5 py-2" title="Radio (m)">
                        <button class="px-3.5 py-2 text-xs bg-primary text-white rounded-lg font-semibold">Consultar</button>
                    </form>
                    <div id="res-q-transbordo" class="text-xs"></div>
                </div>

                <!-- Consulta de Movilidad Accesible -->
                <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-5 space-y-4">
                    <div>
                        <h4 class="font-bold text-gray-800 text-sm"><i class="fa-solid fa-universal-access text-secondary mr-1.5"></i> Consulta de Movilidad Accesible Continua</h4>
                        <p class="text-xs text-gray-500">Invoca <code>FN_RUTA_ACCESIBLE_UNIVERSAL</code> (rutas fijas pavimentadas sin pendientes pronunciadas y paradas con rampa).</p>
                    </div>
                    <form id="form-q-movilidad" class="flex flex-wrap gap-2">
                        <input name="pendiente_max_pct" type="number" step="0.5" min="1" max="30" value="8.0" class="w-28 text-xs border rounded-lg px-2.5 py-2" title="Pendiente máx (%)">
                        <select name="nivel_min_accesibilidad" class="flex-1 text-xs border rounded-lg px-2.5 py-2 bg-white">
                            <option value="4" selected>Paradas Nivel >= 4 (Rampa/Universal)</option>
                            <option value="5">Solo Nivel 5 (Máxima)</option>
                            <option value="3">Paradas Nivel >= 3</option>
                        </select>
                        <button class="px-3.5 py-2 text-xs bg-secondary text-white rounded-lg font-semibold">Consultar</button>
                    </form>
                    <div id="res-q-movilidad" class="text-xs"></div>
                </div>
            </section>
        </div>
    `;

    if (canSeeReport) {
        const kpisEl = container.querySelector("#m2-rep-kpis");
        const repTable = createDataTable(container.querySelector("#m2-rep-table"), {
            endpoint: "/api/m2/reportes/conectividad-aforo",
            defaultSort: "aforo_max",
            defaultDir: "desc",
            pageSize: 20,
            searchPlaceholder: "Filtrar paradas en la matriz...",
            filters: [
                {
                    key: "cod_modo",
                    label: "Modalidad de Transporte",
                    placeholder: "Modalidad de Transporte: Todas",
                    options: (aux.modos || []).map((m) => ({ value: m.cod_modo, label: m.nombre_modo })),
                },
                {
                    key: "nivel_min_accesibilidad",
                    label: "Nivel de Accesibilidad",
                    placeholder: "Nivel de Accesibilidad: Todos",
                    options: [
                        { value: "5", label: "Nivel 5 (Rampa y Ascensor)" },
                        { value: "4", label: "Nivel >= 4 (Universal)" },
                        { value: "3", label: "Nivel >= 3" },
                    ],
                },
                {
                    key: "estado_disponibilidad",
                    label: "Estado de Disponibilidad",
                    placeholder: "Estado de Disponibilidad: Todos",
                    options: ESTADOS_PARADA.map((e) => ({ value: e, label: e })),
                },
            ],
            columns: [
                { key: "cod_terminal", label: "Cód. Terminal", sortable: true, render: (r) => `<span class="font-mono text-xs font-bold text-primary">${escapeHtml(r.cod_terminal)}</span>` },
                { key: "nombre_parada", label: "Nombre", sortable: true },
                { key: "modalidad", label: "Modalidad", sortable: true },
                { key: "frecuencia_min", label: "Frecuencia (min)", sortable: true, render: (r) => `${r.frecuencia_min} min` },
                { key: "aforo_max", label: "Aforo Máx", sortable: true, render: (r) => `<strong>${r.aforo_max} pax</strong>` },
                { key: "capacidad_horaria_pax", label: "Cap./h", sortable: true, render: (r) => `${r.capacidad_horaria_pax} pax/h` },
                { key: "estado_disponibilidad", label: "Estado Operativo", sortable: true, render: (r) => badgeEstadoParada(r.estado_disponibilidad) },
                { key: "estado_via_adyacente", label: "Estado Vía Adyacente", render: (r) => badgeEstadoVia(r.estado_via_adyacente) },
            ],
            onData(data) {
                const k = data.kpis || {};
                kpisEl.innerHTML = `
                    <div class="bg-white p-3.5 rounded-xl border"><p class="text-xs text-gray-500">Paradas</p><p class="text-xl font-bold text-gray-800">${k.total_paradas ?? 0}</p></div>
                    <div class="bg-white p-3.5 rounded-xl border"><p class="text-xs text-emerald-600">Operativas</p><p class="text-xl font-bold text-emerald-700">${k.paradas_operativas ?? 0}</p></div>
                    <div class="bg-white p-3.5 rounded-xl border"><p class="text-xs text-red-600">Con Restricción</p><p class="text-xl font-bold text-red-700">${k.paradas_con_restriccion ?? 0}</p></div>
                    <div class="bg-white p-3.5 rounded-xl border"><p class="text-xs text-blue-700">Aforo Total</p><p class="text-xl font-bold text-primary">${k.aforo_total_pax ?? 0} pax</p></div>
                    <div class="bg-white p-3.5 rounded-xl border"><p class="text-xs text-amber-700">Frec. Promedio</p><p class="text-xl font-bold text-amber-600">${k.frecuencia_promedio_min ?? 0} min</p></div>
                `;
            },
        });

        container.querySelector("#btn-m2-csv").addEventListener("click", async () => {
            try {
                await apiDownload("/api/m2/reportes/conectividad-aforo/csv", repTable.getParams(), "conectividad_aforo_m2.csv");
            } catch (err) {
                ctx.showToast(err.message, "error");
            }
        });
        container.querySelector("#btn-m2-print").addEventListener("click", () => window.print());
    }

    async function runTransbordo() {
        const form = container.querySelector("#form-q-transbordo");
        const out = container.querySelector("#res-q-transbordo");
        const h = aux.hitos[Number(form.hito_idx.value)];
        if (!h) return;
        try {
            const res = await apiGet("/api/m2/consultas/transbordo-5km", {
                cod_estado: h.cod_estado,
                cod_municipio: h.cod_municipio,
                cod_parroquia: h.cod_parroquia,
                nombre_hito: h.nombre_hito,
                radio_max_m: Number(form.radio_max_m.value),
            });
            out.innerHTML = res.items.length
                ? `<div class="space-y-1.5">${res.items
                      .map(
                          (p) => `
                    <div class="flex items-center justify-between p-2.5 bg-gray-50 rounded-lg border">
                        <div>
                            <strong>${escapeHtml(p.cod_terminal)}</strong> · ${escapeHtml(p.nombre_parada)}
                            <div class="text-gray-500">${escapeHtml(p.modalidad)} · Aforo ${p.aforo_max} · Frec ${p.frecuencia_min} min · 💡 Nocturna</div>
                        </div>
                        <span class="font-bold text-primary">${p.distancia_km} km</span>
                    </div>`
                      )
                      .join("")}</div>`
                : '<p class="text-gray-400 italic py-2">Sin paradas operativas e iluminadas en ese radio.</p>';
        } catch (err) {
            ctx.showToast(err.message, "error");
        }
    }

    async function runMovilidad() {
        const form = container.querySelector("#form-q-movilidad");
        const out = container.querySelector("#res-q-movilidad");
        try {
            const res = await apiGet("/api/m2/consultas/movilidad-accesible", {
                pendiente_max_pct: Number(form.pendiente_max_pct.value),
                nivel_min_accesibilidad: Number(form.nivel_min_accesibilidad.value),
            });
            out.innerHTML = res.items.length
                ? `<div class="space-y-1.5">${res.items
                      .map(
                          (r) => `
                    <div class="flex items-center justify-between p-2.5 bg-emerald-50/60 rounded-lg border border-emerald-200">
                        <div>
                            <strong>${escapeHtml(r.nombre_ruta)}</strong> (${escapeHtml(r.nombre_estado)} · ${escapeHtml(r.nombre_municipio)})
                            <div class="text-gray-600">Curador: ${escapeHtml(r.experto_curador)} · ${r.total_pasos} pasos · Pend. máx ${r.pendiente_maxima_ruta_pct}%</div>
                        </div>
                        ${badgeAccesibilidad(r.nivel_min_paradas)}
                    </div>`
                      )
                      .join("")}</div>`
                : '<p class="text-gray-400 italic py-2">Ninguna ruta fija cumple los criterios seleccionados.</p>';
        } catch (err) {
            ctx.showToast(err.message, "error");
        }
    }

    container.querySelector("#form-q-transbordo").addEventListener("submit", (e) => {
        e.preventDefault();
        runTransbordo();
    });
    container.querySelector("#form-q-movilidad").addEventListener("submit", (e) => {
        e.preventDefault();
        runMovilidad();
    });

    runTransbordo();
    runMovilidad();
}

// ============================================================================
// ENRUTADOR PRINCIPAL DEL MÓDULO 2
// ============================================================================

export async function renderM2Route(route, container, ctx) {
    container.innerHTML = `
        <div class="flex items-center justify-center h-48 text-gray-400 text-sm">
            <i class="fa-solid fa-spinner fa-spin mr-2"></i> Cargando Módulo 2...
        </div>
    `;
    try {
        switch (route) {
            case "m2-vias":
                await renderViasView(container, ctx);
                break;
            case "m2-paradas":
                await renderParadasView(container, ctx);
                break;
            case "m2-rutas":
                await renderRutasView(container, ctx);
                break;
            case "m2-historiales":
                await renderHistorialesView(container, ctx);
                break;
            case "m2-ruteo-inclusivo":
                await renderRuteoInclusivoView(container, ctx);
                break;
            case "m2-reportes":
                await renderReportesView(container, ctx);
                break;
            default:
                await renderViasView(container, ctx);
        }
    } catch (err) {
        container.innerHTML = `
            <div class="p-6 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
                <i class="fa-solid fa-triangle-exclamation mr-2"></i> Error al cargar el Módulo 2: ${escapeHtml(err.message)}
            </div>
        `;
    }
}
