/**
 * ============================================================================
 * Archivo: frontend/js/modules/m1_patrimonio.js
 * Módulo: Módulo 1 - Territorio, Hitos Turísticos y Realidad Aumentada
 * Autor responsable: José Alejandro Montes de Oca Tineo - C.I. 31.066.053
 * Descripción: Vistas modulares ES6 para Territorio (RF-CRUD-01), Hitos y
 *              Ficha Integral (RF-CRUD-02), Horarios y Eventos (RF-CRUD-04),
 *              Catálogo RA y Visor Patrimonial SVG 3D (RF-CRUD-03 / RF-VA-01),
 *              y Reporte Estratégico + Consulta Fines de Semana.
 * ============================================================================
 */
import { apiDelete, apiDownload, apiGet, apiPost, apiPut, escapeHtml } from "../api.js";
import { createDataTable } from "../components/dataTable.js";

const ESTADOS_OPERATIVOS = [
    "Disponible",
    "En restauracion",
    "Clausurado temporalmente",
    "Cerrado permanentemente",
];

const ESTADOS_CONSERVACION = ["Optimo", "Bueno", "Regular", "Deteriorado", "Critico"];

const DIAS_SEMANA = ["Lunes", "Martes", "Miercoles", "Jueves", "Viernes", "Sabado", "Domingo"];

const TIPOS_DEMARCACION = ["Urbana", "Rural", "Mixta"];

const TIPOS_RECURSO_3D = [
    "Modelo 3D",
    "Reconstruccion Historica",
    "Guia Flotante",
    "Audiovisual Interactivo",
];

function badgeOperativo(estado) {
    const map = {
        Disponible: "bg-emerald-100 text-emerald-800 border-emerald-200",
        "En restauracion": "bg-amber-100 text-amber-800 border-amber-200",
        "Clausurado temporalmente": "bg-orange-100 text-orange-800 border-orange-200",
        "Cerrado permanentemente": "bg-red-100 text-red-800 border-red-200",
    };
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        map[estado] || "bg-gray-100 text-gray-700 border-gray-200"
    }">${escapeHtml(estado)}</span>`;
}

function badgeConservacion(estado) {
    const map = {
        Optimo: "bg-emerald-50 text-emerald-700 border-emerald-200",
        Bueno: "bg-blue-50 text-blue-700 border-blue-200",
        Regular: "bg-amber-50 text-amber-700 border-amber-200",
        Deteriorado: "bg-orange-100 text-orange-800 border-orange-200",
        Critico: "bg-red-100 text-red-800 border-red-300 font-semibold",
    };
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs border ${
        map[estado] || "bg-gray-100 text-gray-700 border-gray-200"
    }">${escapeHtml(estado)}</span>`;
}

async function fetchCatalogs() {
    const [estRes, munRes, parRes, catRes, hitoRes, recRes] = await Promise.all([
        apiGet("/api/m1/estados", { page_size: 100, sort_by: "nombre_estado" }),
        apiGet("/api/m1/municipios", { page_size: 100, sort_by: "nombre_municipio" }),
        apiGet("/api/m1/parroquias", { page_size: 100, sort_by: "nombre_parroquia" }),
        apiGet("/api/m1/categorias", { page_size: 100, sort_by: "nombre_categoria" }),
        apiGet("/api/m1/hitos", { page_size: 100, sort_by: "nombre_hito" }),
        apiGet("/api/m1/recursos-3d", { page_size: 100, sort_by: "cod_recurso_3d" }),
    ]);
    return {
        estados: estRes.items || [],
        municipios: munRes.items || [],
        parroquias: parRes.items || [],
        categorias: catRes.items || [],
        hitos: hitoRes.items || [],
        recursos: recRes.items || [],
    };
}

function populateTerritorioSelects({
    estSel,
    munSel,
    parSel,
    hitoSel = null,
    catalogs,
    selected = {},
}) {
    const fillEstados = () => {
        estSel.innerHTML = catalogs.estados
            .map((e) => `<option value="${escapeHtml(e.cod_estado)}">${escapeHtml(e.nombre_estado)} (${escapeHtml(e.cod_estado)})</option>`)
            .join("");
        if (selected.cod_estado) estSel.value = selected.cod_estado;
    };

    const fillMunicipios = () => {
        const est = estSel.value;
        const muns = catalogs.municipios.filter((m) => m.cod_estado === est);
        munSel.innerHTML = muns.length
            ? muns
                  .map(
                      (m) =>
                          `<option value="${escapeHtml(m.cod_municipio)}">${escapeHtml(m.nombre_municipio)} (${escapeHtml(m.cod_municipio)})</option>`
                  )
                  .join("")
            : '<option value="">-- Sin municipios --</option>';
        if (selected.cod_municipio && muns.some((m) => m.cod_municipio === selected.cod_municipio)) {
            munSel.value = selected.cod_municipio;
        }
    };

    const fillParroquias = () => {
        if (!parSel) return;
        const est = estSel.value;
        const mun = munSel.value;
        const pars = catalogs.parroquias.filter((p) => p.cod_estado === est && p.cod_municipio === mun);
        parSel.innerHTML = pars.length
            ? pars
                  .map(
                      (p) =>
                          `<option value="${escapeHtml(p.cod_parroquia)}">${escapeHtml(p.nombre_parroquia)} (${escapeHtml(p.cod_parroquia)})</option>`
                  )
                  .join("")
            : '<option value="">-- Sin parroquias --</option>';
        if (selected.cod_parroquia && pars.some((p) => p.cod_parroquia === selected.cod_parroquia)) {
            parSel.value = selected.cod_parroquia;
        }
    };

    const fillHitos = () => {
        if (!hitoSel) return;
        const est = estSel.value;
        const mun = munSel.value;
        const par = parSel.value;
        const hitos = catalogs.hitos.filter(
            (h) => h.cod_estado === est && h.cod_municipio === mun && h.cod_parroquia === par
        );
        hitoSel.innerHTML = hitos.length
            ? hitos
                  .map((h) => `<option value="${escapeHtml(h.nombre_hito)}">${escapeHtml(h.nombre_hito)} (${escapeHtml(h.estado_operativo)})</option>`)
                  .join("")
            : '<option value="">-- Sin hitos en parroquia --</option>';
        if (selected.nombre_hito && hitos.some((h) => h.nombre_hito === selected.nombre_hito)) {
            hitoSel.value = selected.nombre_hito;
        }
    };

    fillEstados();
    fillMunicipios();
    fillParroquias();
    fillHitos();

    estSel.addEventListener("change", () => {
        selected = {};
        fillMunicipios();
        fillParroquias();
        fillHitos();
    });
    munSel.addEventListener("change", () => {
        selected = {};
        fillParroquias();
        fillHitos();
    });
    if (parSel) {
        parSel.addEventListener("change", () => {
            selected = {};
            fillHitos();
        });
    }
}

export function renderM1Route(route, container, ctx) {
    if (route === "m1-territorio") return renderTerritorio(container, ctx);
    if (route === "m1-hitos") return renderHitos(container, ctx);
    if (route === "m1-horarios-eventos") return renderHorariosEventos(container, ctx);
    if (route === "m1-ra-visor") return renderRAVisor(container, ctx);
    if (route === "m1-reportes") return renderReportes(container, ctx);
    return renderHitos(container, ctx);
}

/* ============================================================================
 * SUB-VISTA 1: TERRITORIO JERÁRQUICO (RF-CRUD-01)
 * ==========================================================================*/
async function renderTerritorio(container, ctx) {
    const canEdit = ctx.profile?.perfil === "Admin";
    let activeTab = "estados";
    let catalogs = await fetchCatalogs();
    let tableApi = null;

    container.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 class="text-xl font-bold text-gray-800">División Político-Territorial de Venezuela</h3>
                    <p class="text-sm text-gray-500">Jerarquía Estado &rarr; Municipio &rarr; Parroquia con claves compuestas y homonimia territorial.${
                        canEdit ? "" : ' <span class="ml-2 px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-600 border">Modo solo lectura</span>'
                    }</p>
                </div>
                <button id="m1-ter-new-btn" class="${canEdit ? "" : "hidden "}px-4 py-2 bg-secondary text-white rounded-lg font-medium hover:bg-emerald-600 shadow-sm text-sm">
                    <i class="fa-solid fa-plus mr-1.5"></i> Nuevo Registro
                </button>
            </div>

            <div class="flex space-x-2 border-b border-gray-200">
                <button data-tab="estados" class="ter-tab px-4 py-2.5 text-sm font-semibold border-b-2 border-primary text-primary">
                    <i class="fa-solid fa-map mr-1.5"></i> Estados
                </button>
                <button data-tab="municipios" class="ter-tab px-4 py-2.5 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700">
                    <i class="fa-solid fa-city mr-1.5"></i> Municipios (Homonimia)
                </button>
                <button data-tab="parroquias" class="ter-tab px-4 py-2.5 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700">
                    <i class="fa-solid fa-location-dot mr-1.5"></i> Parroquias
                </button>
            </div>

            <div id="m1-ter-table"></div>
        </div>
    `;

    const tableWrap = container.querySelector("#m1-ter-table");
    const newBtn = container.querySelector("#m1-ter-new-btn");

    const openEstadoModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Estado (${row.cod_estado})` : "Registrar Nuevo Estado",
            html: `
                <form id="frm-estado" class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Código de Estado (máx. 6) *</label>
                        <input name="cod_estado" value="${escapeHtml(row?.cod_estado || "")}" ${isEdit ? "readonly" : "required"}
                            maxlength="6" placeholder="Ej. AR"
                            class="w-full border border-gray-300 rounded-lg px-3 py-2 uppercase ${isEdit ? "bg-gray-100" : ""}">
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre Oficial del Estado *</label>
                        <input name="nombre_estado" value="${escapeHtml(row?.nombre_estado || "")}" required maxlength="100"
                            placeholder="Ej. Aragua" class="w-full border border-gray-300 rounded-lg px-3 py-2">
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-estado").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m1/estados/${encodeURIComponent(row.cod_estado)}`, {
                                nombre_estado: fd.get("nombre_estado"),
                            });
                            ctx.showToast("Estado actualizado correctamente.", "success");
                        } else {
                            await apiPost("/api/m1/estados", {
                                cod_estado: fd.get("cod_estado"),
                                nombre_estado: fd.get("nombre_estado"),
                            });
                            ctx.showToast("Estado registrado correctamente.", "success");
                        }
                        ctx.closeModal();
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openMunicipioModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Municipio (${row.cod_estado}/${row.cod_municipio})` : "Registrar Municipio",
            html: `
                <form id="frm-municipio" class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Estado Padre *</label>
                        <select name="cod_estado" ${isEdit ? "disabled" : "required"} class="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white">
                            ${catalogs.estados
                                .map(
                                    (e) =>
                                        `<option value="${escapeHtml(e.cod_estado)}" ${
                                            row?.cod_estado === e.cod_estado ? "selected" : ""
                                        }>${escapeHtml(e.nombre_estado)} (${escapeHtml(e.cod_estado)})</option>`
                                )
                                .join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Código de Municipio *</label>
                        <input name="cod_municipio" value="${escapeHtml(row?.cod_municipio || "")}" ${isEdit ? "readonly" : "required"}
                            maxlength="10" placeholder="Ej. GIR"
                            class="w-full border border-gray-300 rounded-lg px-3 py-2 uppercase ${isEdit ? "bg-gray-100" : ""}">
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre del Municipio *</label>
                        <input name="nombre_municipio" value="${escapeHtml(row?.nombre_municipio || "")}" required maxlength="120"
                            placeholder="Ej. Sucre o Girardot" class="w-full border border-gray-300 rounded-lg px-3 py-2">
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-municipio").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut(
                                `/api/m1/municipios/${encodeURIComponent(row.cod_estado)}/${encodeURIComponent(row.cod_municipio)}`,
                                { nombre_municipio: fd.get("nombre_municipio") }
                            );
                            ctx.showToast("Municipio actualizado.", "success");
                        } else {
                            await apiPost("/api/m1/municipios", {
                                cod_estado: fd.get("cod_estado"),
                                cod_municipio: fd.get("cod_municipio"),
                                nombre_municipio: fd.get("nombre_municipio"),
                            });
                            ctx.showToast("Municipio registrado.", "success");
                        }
                        ctx.closeModal();
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openParroquiaModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit
                ? `Editar Parroquia (${row.cod_estado}/${row.cod_municipio}/${row.cod_parroquia})`
                : "Registrar Parroquia",
            html: `
                <form id="frm-parroquia" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Estado *</label>
                            <select id="par-est" name="cod_estado" ${isEdit ? "disabled" : "required"} class="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white"></select>
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Municipio *</label>
                            <select id="par-mun" name="cod_municipio" ${isEdit ? "disabled" : "required"} class="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white"></select>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Código de Parroquia *</label>
                            <input name="cod_parroquia" value="${escapeHtml(row?.cod_parroquia || "")}" ${isEdit ? "readonly" : "required"}
                                maxlength="10" placeholder="Ej. CHUAO"
                                class="w-full border border-gray-300 rounded-lg px-3 py-2 uppercase ${isEdit ? "bg-gray-100" : ""}">
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Tipo de Demarcación *</label>
                            <select name="tipo_demarcacion" class="w-full border border-gray-300 rounded-lg px-3 py-2 bg-white">
                                ${TIPOS_DEMARCACION.map(
                                    (t) => `<option value="${t}" ${row?.tipo_demarcacion === t ? "selected" : ""}>${t}</option>`
                                ).join("")}
                            </select>
                        </div>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Nombre de la Parroquia *</label>
                        <input name="nombre_parroquia" value="${escapeHtml(row?.nombre_parroquia || "")}" required maxlength="120"
                            placeholder="Ej. San Jose o Chuao" class="w-full border border-gray-300 rounded-lg px-3 py-2">
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                populateTerritorioSelects({
                    estSel: body.querySelector("#par-est"),
                    munSel: body.querySelector("#par-mun"),
                    parSel: null,
                    catalogs,
                    selected: row || {},
                });
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-parroquia").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut(
                                `/api/m1/parroquias/${encodeURIComponent(row.cod_estado)}/${encodeURIComponent(row.cod_municipio)}/${encodeURIComponent(row.cod_parroquia)}`,
                                {
                                    nombre_parroquia: fd.get("nombre_parroquia"),
                                    tipo_demarcacion: fd.get("tipo_demarcacion"),
                                }
                            );
                            ctx.showToast("Parroquia actualizada.", "success");
                        } else {
                            await apiPost("/api/m1/parroquias", {
                                cod_estado: fd.get("cod_estado"),
                                cod_municipio: fd.get("cod_municipio"),
                                cod_parroquia: fd.get("cod_parroquia"),
                                nombre_parroquia: fd.get("nombre_parroquia"),
                                tipo_demarcacion: fd.get("tipo_demarcacion"),
                            });
                            ctx.showToast("Parroquia registrada.", "success");
                        }
                        ctx.closeModal();
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    function mountTab(tab) {
        activeTab = tab;
        container.querySelectorAll(".ter-tab").forEach((b) => {
            const on = b.dataset.tab === tab;
            b.classList.toggle("border-primary", on);
            b.classList.toggle("text-primary", on);
            b.classList.toggle("font-semibold", on);
            b.classList.toggle("border-transparent", !on);
            b.classList.toggle("text-gray-500", !on);
        });

        if (tab === "estados") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Nuevo Estado';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/estados",
                defaultSort: "nombre_estado",
                searchPlaceholder: "Buscar estado por código o nombre...",
                columns: [
                    { key: "cod_estado", label: "Código", sortable: true, cellClass: "font-mono font-semibold text-primary" },
                    { key: "nombre_estado", label: "Estado", sortable: true },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openEstadoModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar el estado "${r.nombre_estado}" (${r.cod_estado})?`)) return;
                            try {
                                await apiDelete(`/api/m1/estados/${encodeURIComponent(r.cod_estado)}`);
                                ctx.showToast("Estado eliminado.", "success");
                                catalogs = await fetchCatalogs();
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        } else if (tab === "municipios") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Nuevo Municipio';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/municipios",
                defaultSort: "nombre_estado",
                searchPlaceholder: "Buscar municipio o estado (ej. Sucre, Libertador)...",
                quickButtons: [
                    { label: 'Homónimos: "Sucre"', q: "Sucre" },
                    { label: 'Homónimos: "Libertador"', q: "Libertador" },
                    { label: "Ver todos", q: "" },
                ],
                filters: [
                    {
                        key: "cod_estado",
                        label: "Estado",
                        placeholder: "Todos los estados",
                        options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                    },
                ],
                columns: [
                    { key: "cod_estado", label: "Cód. Est.", sortable: true, cellClass: "font-mono text-xs text-gray-500" },
                    { key: "nombre_estado", label: "Estado", sortable: true },
                    { key: "cod_municipio", label: "Cód. Mun.", sortable: true, cellClass: "font-mono font-semibold text-primary" },
                    { key: "nombre_municipio", label: "Municipio", sortable: true },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openMunicipioModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar municipio "${r.nombre_municipio}" de ${r.nombre_estado}?`)) return;
                            try {
                                await apiDelete(
                                    `/api/m1/municipios/${encodeURIComponent(r.cod_estado)}/${encodeURIComponent(r.cod_municipio)}`
                                );
                                ctx.showToast("Municipio eliminado.", "success");
                                catalogs = await fetchCatalogs();
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        } else {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Nueva Parroquia';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/parroquias",
                defaultSort: "nombre_parroquia",
                searchPlaceholder: "Buscar parroquia (ej. San Jose, Catedral)...",
                quickButtons: [
                    { label: 'Homónimas: "San Jose"', q: "San Jose" },
                    { label: 'Homónimas: "Catedral"', q: "Catedral" },
                    { label: "Ver todas", q: "" },
                ],
                filters: [
                    {
                        key: "cod_estado",
                        label: "Estado",
                        placeholder: "Todos los estados",
                        options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                    },
                    {
                        key: "tipo_demarcacion",
                        label: "Demarcación",
                        placeholder: "Todas las demarcaciones",
                        options: TIPOS_DEMARCACION.map((t) => ({ value: t, label: t })),
                    },
                ],
                columns: [
                    { key: "nombre_estado", label: "Estado", sortable: true },
                    { key: "nombre_municipio", label: "Municipio", sortable: true },
                    { key: "cod_parroquia", label: "Cód. Parr.", sortable: true, cellClass: "font-mono text-primary font-semibold" },
                    { key: "nombre_parroquia", label: "Parroquia", sortable: true },
                    {
                        key: "tipo_demarcacion",
                        label: "Demarcación",
                        sortable: true,
                        render: (r) =>
                            `<span class="px-2 py-0.5 text-xs rounded bg-slate-100 text-slate-700 border">${escapeHtml(r.tipo_demarcacion)}</span>`,
                    },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openParroquiaModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar parroquia "${r.nombre_parroquia}"?`)) return;
                            try {
                                await apiDelete(
                                    `/api/m1/parroquias/${encodeURIComponent(r.cod_estado)}/${encodeURIComponent(r.cod_municipio)}/${encodeURIComponent(r.cod_parroquia)}`
                                );
                                ctx.showToast("Parroquia eliminada.", "success");
                                catalogs = await fetchCatalogs();
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        }
    }

    container.querySelectorAll(".ter-tab").forEach((btn) => {
        btn.addEventListener("click", () => mountTab(btn.dataset.tab));
    });
    newBtn.addEventListener("click", () => {
        if (activeTab === "estados") openEstadoModal(null);
        else if (activeTab === "municipios") openMunicipioModal(null);
        else openParroquiaModal(null);
    });

    mountTab("estados");
}

/* ============================================================================
 * SUB-VISTA 2: HITOS TURÍSTICOS Y FICHA INTEGRAL (RF-CRUD-02)
 * ==========================================================================*/
async function renderHitos(container, ctx) {
    const perfil = ctx.profile?.perfil || "Visitante";
    const canEditPatrimonio = perfil === "Admin" || perfil === "Ente";
    const canEditCat = perfil === "Admin";
    let catalogs = await fetchCatalogs();
    let tableApi = null;

    container.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 class="text-xl font-bold text-gray-800">Catálogo de Hitos Turísticos y Patrimoniales</h3>
                    <p class="text-sm text-gray-500">Registro transaccional vía SP_REGISTRAR_HITO_COMPLETO, validación diferida RR-M1-02 / RR-M1-04 y Ficha Integral.${
                        canEditPatrimonio ? "" : ' <span class="ml-2 px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-600 border">Modo consulta</span>'
                    }</p>
                </div>
                <div class="flex items-center space-x-2">
                    <button id="m1-cat-btn" class="${canEditCat ? "" : "hidden "}px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 text-sm font-medium">
                        <i class="fa-solid fa-tags mr-1.5 text-primary"></i> Categorías (${catalogs.categorias.length})
                    </button>
                    <button id="m1-hito-new-btn" class="${canEditPatrimonio ? "" : "hidden "}px-4 py-2 bg-secondary text-white rounded-lg hover:bg-emerald-600 shadow-sm text-sm font-medium">
                        <i class="fa-solid fa-plus mr-1.5"></i> Nuevo Hito (SP Atómico)
                    </button>
                </div>
            </div>

            <div id="m1-hitos-table"></div>
        </div>
    `;

    const openCategoriasModal = () => {
        ctx.openModal({
            title: "Gestión de Categorías Turísticas",
            html: `
                <div class="space-y-4">
                    <div class="max-h-56 overflow-y-auto border rounded-lg divide-y">
                        ${catalogs.categorias
                            .map(
                                (c) => `
                                <div class="p-3 flex items-start justify-between gap-2 text-sm">
                                    <div>
                                        <p class="font-semibold text-gray-800">#${c.id_categoria} · ${escapeHtml(c.nombre_categoria)}</p>
                                        <p class="text-xs text-gray-500">${escapeHtml(c.descripcion)}</p>
                                    </div>
                                </div>`
                            )
                            .join("")}
                    </div>
                    <form id="frm-new-cat" class="space-y-3 border-t pt-4">
                        <h4 class="text-sm font-semibold text-primary">Agregar nueva categoría</h4>
                        <input name="nombre_categoria" required maxlength="100" placeholder="Nombre de categoría"
                            class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                        <textarea name="descripcion" required rows="2" placeholder="Descripción de la categoría"
                            class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></textarea>
                        <div class="flex justify-end">
                            <button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-blue-900">Crear Categoría</button>
                        </div>
                    </form>
                </div>
            `,
            onRender: (body) => {
                body.querySelector("#frm-new-cat").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        await apiPost("/api/m1/categorias", {
                            nombre_categoria: fd.get("nombre_categoria"),
                            descripcion: fd.get("descripcion"),
                        });
                        ctx.showToast("Categoría creada.", "success");
                        catalogs = await fetchCatalogs();
                        openCategoriasModal();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openCreateHitoModal = () => {
        ctx.openModal({
            title: "Registrar Hito Turístico (SP_REGISTRAR_HITO_COMPLETO)",
            wide: true,
            html: `
                <form id="frm-create-hito" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Estado *</label>
                            <select id="ch-est" name="cod_estado" required class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"></select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Municipio *</label>
                            <select id="ch-mun" name="cod_municipio" required class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"></select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Parroquia *</label>
                            <select id="ch-par" name="cod_parroquia" required class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"></select>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Nombre del Hito *</label>
                            <input name="nombre_hito" required maxlength="150" placeholder="Ej. Catedral de Caracas"
                                class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div class="grid grid-cols-2 gap-2">
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">Estado Operativo</label>
                                <select name="estado_operativo" class="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white">
                                    ${ESTADOS_OPERATIVOS.map((s) => `<option value="${s}">${s}</option>`).join("")}
                                </select>
                            </div>
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">Conservación</label>
                                <select name="estado_conservacion" class="w-full border border-gray-300 rounded-lg px-2 py-2 text-sm bg-white">
                                    ${ESTADOS_CONSERVACION.map((s) => `<option value="${s}">${s}</option>`).join("")}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
                        <textarea name="descripcion" required rows="2" placeholder="Reseña histórica, arquitectónica o natural del hito..."
                            class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"></textarea>
                    </div>

                    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-lg border">
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Latitud [-90, 90] *</label>
                            <input type="number" step="0.000001" name="latitud" required value="10.506550"
                                class="w-full border border-gray-300 rounded px-2.5 py-1.5 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Longitud [-180, 180] *</label>
                            <input type="number" step="0.000001" name="longitud" required value="-66.914200"
                                class="w-full border border-gray-300 rounded px-2.5 py-1.5 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Elevación msnm *</label>
                            <input type="number" step="0.01" min="0" name="elevacion" required value="900.00"
                                class="w-full border border-gray-300 rounded px-2.5 py-1.5 text-sm">
                        </div>
                        <div class="flex items-end pb-1">
                            <label class="inline-flex items-center text-sm font-medium text-gray-700 cursor-pointer">
                                <input id="ch-libre" type="checkbox" name="libre_acceso" class="mr-2 rounded text-primary">
                                Libre Acceso
                            </label>
                        </div>
                    </div>

                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1.5">Categorías (RR-M1-04: mínimo 1) *</label>
                        <div class="grid grid-cols-2 md:grid-cols-4 gap-2 p-3 border rounded-lg bg-white">
                            ${catalogs.categorias
                                .map(
                                    (c, idx) => `
                                    <label class="inline-flex items-center text-xs text-gray-700 cursor-pointer">
                                        <input type="checkbox" name="categorias" value="${c.id_categoria}" ${idx === 0 ? "checked" : ""} class="mr-1.5 rounded text-primary">
                                        ${escapeHtml(c.nombre_categoria)}
                                    </label>`
                                )
                                .join("")}
                        </div>
                    </div>

                    <div class="p-3 border rounded-lg bg-blue-50/50 border-blue-200 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="text-xs font-semibold text-primary">Horario Inicial (Obligatorio si NO es de Libre Acceso · RR-M1-02)</span>
                            <label class="inline-flex items-center text-xs text-gray-700 cursor-pointer">
                                <input id="ch-inc-horario" type="checkbox" checked class="mr-1.5 rounded text-primary"> Incluir horario
                            </label>
                        </div>
                        <div id="ch-horario-fields" class="grid grid-cols-3 gap-2">
                            <select name="dia_semana" class="border border-gray-300 rounded px-2 py-1.5 text-xs bg-white">
                                ${DIAS_SEMANA.map((d) => `<option value="${d}" ${d === "Sabado" ? "selected" : ""}>${d}</option>`).join("")}
                            </select>
                            <input type="time" name="hora_apertura" value="09:00" class="border border-gray-300 rounded px-2 py-1.5 text-xs bg-white">
                            <input type="time" name="hora_cierre" value="17:00" class="border border-gray-300 rounded px-2 py-1.5 text-xs bg-white">
                        </div>
                    </div>

                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-secondary text-white rounded-lg hover:bg-emerald-600 font-medium">
                            <i class="fa-solid fa-save mr-1.5"></i> Registrar Hito
                        </button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                populateTerritorioSelects({
                    estSel: body.querySelector("#ch-est"),
                    munSel: body.querySelector("#ch-mun"),
                    parSel: body.querySelector("#ch-par"),
                    catalogs,
                });
                const incCheck = body.querySelector("#ch-inc-horario");
                const horFields = body.querySelector("#ch-horario-fields");
                incCheck.addEventListener("change", () => {
                    horFields.classList.toggle("opacity-40", !incCheck.checked);
                    horFields.querySelectorAll("input, select").forEach((el) => {
                        el.disabled = !incCheck.checked;
                    });
                });

                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-create-hito").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const cats = fd.getAll("categorias").map(Number);
                    if (cats.length === 0) {
                        ctx.showToast("RR-M1-04: Seleccione al menos una categoría.", "warning");
                        return;
                    }
                    const payload = {
                        cod_estado: fd.get("cod_estado"),
                        cod_municipio: fd.get("cod_municipio"),
                        cod_parroquia: fd.get("cod_parroquia"),
                        nombre_hito: fd.get("nombre_hito"),
                        descripcion: fd.get("descripcion"),
                        estado_operativo: fd.get("estado_operativo"),
                        libre_acceso: body.querySelector("#ch-libre").checked,
                        estado_conservacion: fd.get("estado_conservacion"),
                        latitud: Number(fd.get("latitud")),
                        longitud: Number(fd.get("longitud")),
                        elevacion: Number(fd.get("elevacion")),
                        categorias: cats,
                        dia_semana: incCheck.checked ? fd.get("dia_semana") : null,
                        hora_apertura: incCheck.checked ? fd.get("hora_apertura") : null,
                        hora_cierre: incCheck.checked ? fd.get("hora_cierre") : null,
                    };
                    try {
                        await apiPost("/api/m1/hitos", payload);
                        ctx.showToast("Hito turístico registrado atómicamente con SP_REGISTRAR_HITO_COMPLETO.", "success");
                        ctx.closeModal();
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                        ctx.refreshHealth();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openEditHitoModal = (row) => {
        ctx.openModal({
            title: `Editar Hito · ${row.nombre_hito}`,
            html: `
                <form id="frm-edit-hito" class="space-y-4">
                    <div class="text-xs text-gray-500 bg-gray-50 p-2.5 rounded border">
                        <strong>Clave compuesta:</strong> ${escapeHtml(row.delimitacion_territorial)} · <code>${escapeHtml(row.cod_estado)}/${escapeHtml(row.cod_municipio)}/${escapeHtml(row.cod_parroquia)}</code>
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Estado Operativo</label>
                            <select name="estado_operativo" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white">
                                ${ESTADOS_OPERATIVOS.map(
                                    (s) => `<option value="${s}" ${row.estado_operativo === s ? "selected" : ""}>${s}</option>`
                                ).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Estado de Conservación</label>
                            <select name="estado_conservacion" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white">
                                ${ESTADOS_CONSERVACION.map(
                                    (s) => `<option value="${s}" ${row.estado_conservacion === s ? "selected" : ""}>${s}</option>`
                                ).join("")}
                            </select>
                        </div>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
                        <textarea name="descripcion" required rows="3" class="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">${escapeHtml(row.descripcion)}</textarea>
                    </div>
                    <div class="grid grid-cols-3 gap-3">
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Latitud</label>
                            <input type="number" step="0.000001" name="latitud" required value="${row.latitud}" class="w-full border rounded px-2.5 py-1.5 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Longitud</label>
                            <input type="number" step="0.000001" name="longitud" required value="${row.longitud}" class="w-full border rounded px-2.5 py-1.5 text-sm">
                        </div>
                        <div>
                            <label class="block text-xs font-medium text-gray-600 mb-1">Elevación msnm</label>
                            <input type="number" step="0.01" min="0" name="elevacion" required value="${row.elevacion}" class="w-full border rounded px-2.5 py-1.5 text-sm">
                        </div>
                    </div>
                    <label class="inline-flex items-center text-sm font-medium text-gray-700">
                        <input id="eh-libre" type="checkbox" ${row.libre_acceso ? "checked" : ""} class="mr-2 rounded text-primary">
                        Libre Acceso (si desmarca sin horarios registrados, RR-M1-02 rechazará el cambio en COMMIT)
                    </label>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar Cambios</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-edit-hito").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        await apiPut("/api/m1/hitos", {
                            cod_estado: row.cod_estado,
                            cod_municipio: row.cod_municipio,
                            cod_parroquia: row.cod_parroquia,
                            nombre_hito: row.nombre_hito,
                            descripcion: fd.get("descripcion"),
                            estado_operativo: fd.get("estado_operativo"),
                            libre_acceso: body.querySelector("#eh-libre").checked,
                            estado_conservacion: fd.get("estado_conservacion"),
                            latitud: Number(fd.get("latitud")),
                            longitud: Number(fd.get("longitud")),
                            elevacion: Number(fd.get("elevacion")),
                        });
                        ctx.showToast("Hito actualizado.", "success");
                        ctx.closeModal();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openFichaIntegral = async (row) => {
        ctx.openModal({
            title: `Ficha Integral · ${row.nombre_hito}`,
            wide: true,
            html: '<div class="py-12 text-center text-gray-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Cargando ficha desde PostgreSQL...</div>',
        });

        try {
            const det = await apiGet("/api/m1/hitos/detalle", {
                cod_estado: row.cod_estado,
                cod_municipio: row.cod_municipio,
                cod_parroquia: row.cod_parroquia,
                nombre_hito: row.nombre_hito,
            });
            const f = det.ficha;
            const unusedCats = catalogs.categorias.filter(
                (c) => !det.categorias.some((dc) => dc.id_categoria === c.id_categoria)
            );

            const body = ctx.openModal({
                title: `Ficha Integral · ${f.nombre_hito}`,
                wide: true,
                html: `
                    <div class="space-y-5 text-sm">
                        <div class="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-wrap justify-between gap-3">
                            <div>
                                <p class="text-xs text-primary font-semibold uppercase">${escapeHtml(f.delimitacion_territorial)} (${escapeHtml(f.tipo_demarcacion)})</p>
                                <h4 class="text-lg font-bold text-gray-900 mt-0.5">${escapeHtml(f.nombre_hito)}</h4>
                                <p class="text-gray-600 mt-1">${escapeHtml(f.descripcion)}</p>
                            </div>
                            <div class="flex flex-col items-end space-y-1.5">
                                ${badgeOperativo(f.estado_operativo)}
                                ${badgeConservacion(f.estado_conservacion)}
                                <span class="text-xs text-gray-600">${f.libre_acceso ? "Libre acceso al público" : "Acceso controlado por horario"}</span>
                            </div>
                        </div>

                        <div class="grid grid-cols-3 gap-3 text-center">
                            <div class="bg-gray-50 p-3 rounded-lg border">
                                <p class="text-xs text-gray-500">Latitud</p>
                                <p class="font-mono font-bold text-gray-800">${f.latitud}</p>
                            </div>
                            <div class="bg-gray-50 p-3 rounded-lg border">
                                <p class="text-xs text-gray-500">Longitud</p>
                                <p class="font-mono font-bold text-gray-800">${f.longitud}</p>
                            </div>
                            <div class="bg-gray-50 p-3 rounded-lg border">
                                <p class="text-xs text-gray-500">Elevación (msnm)</p>
                                <p class="font-mono font-bold text-gray-800">${f.elevacion} m</p>
                            </div>
                        </div>

                        <!-- Categorías con gestión en vivo -->
                        <div class="border rounded-xl p-4 space-y-3">
                            <div class="flex flex-wrap items-center justify-between gap-2">
                                <h5 class="font-semibold text-gray-800"><i class="fa-solid fa-tags text-primary mr-1.5"></i> Categorías (RR-M1-04)</h5>
                                ${
                                    canEditPatrimonio && unusedCats.length > 0
                                        ? `<div class="flex items-center space-x-2">
                                            <select id="ficha-add-cat-sel" class="text-xs border rounded px-2 py-1 bg-white">
                                                ${unusedCats.map((c) => `<option value="${c.id_categoria}">${escapeHtml(c.nombre_categoria)}</option>`).join("")}
                                            </select>
                                            <button id="ficha-add-cat-btn" type="button" class="px-2.5 py-1 text-xs bg-primary text-white rounded hover:bg-blue-900">+ Asignar</button>
                                           </div>`
                                        : ""
                                }
                            </div>
                            <div class="flex flex-wrap gap-2">
                                ${det.categorias
                                    .map(
                                        (c) => `
                                        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs bg-blue-50 text-primary border border-blue-200">
                                            ${escapeHtml(c.nombre_categoria)}
                                            ${
                                                canEditPatrimonio
                                                    ? `<button type="button" data-del-cat="${c.id_categoria}" title="Quitar categoría" class="text-blue-400 hover:text-red-600 font-bold">&times;</button>`
                                                    : ""
                                            }
                                        </span>`
                                    )
                                    .join("")}
                            </div>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div class="border rounded-xl p-4">
                                <h5 class="font-semibold text-gray-800 mb-2"><i class="fa-regular fa-clock text-primary mr-1.5"></i> Horarios (${det.horarios.length})</h5>
                                ${
                                    det.horarios.length
                                        ? `<ul class="space-y-1 text-xs">${det.horarios
                                              .map(
                                                  (h) =>
                                                      `<li class="flex justify-between py-1 border-b last:border-0"><span>${escapeHtml(h.dia_semana)}</span><span class="font-mono">${escapeHtml(h.hora_apertura.slice(0, 5))} - ${escapeHtml(h.hora_cierre.slice(0, 5))}</span></li>`
                                              )
                                              .join("")}</ul>`
                                        : '<p class="text-xs text-gray-400 italic">Sin horarios específicos (Libre acceso).</p>'
                                }
                            </div>
                            <div class="border rounded-xl p-4">
                                <h5 class="font-semibold text-gray-800 mb-2"><i class="fa-solid fa-vr-cardboard text-primary mr-1.5"></i> Anclajes RA (${det.anclajes_ra.length})</h5>
                                ${
                                    det.anclajes_ra.length
                                        ? `<ul class="space-y-1.5 text-xs">${det.anclajes_ra
                                              .map(
                                                  (a) =>
                                                      `<li class="p-2 bg-gray-50 rounded border flex justify-between"><span><strong>${escapeHtml(a.cod_recurso_3d)}</strong> · ${escapeHtml(a.tipo_recurso)}</span><span class="font-mono">Radio ${a.radio_activacion_m}m · Az ${a.azimut}&deg;</span></li>`
                                              )
                                              .join("")}</ul>`
                                        : '<p class="text-xs text-gray-400 italic">No posee anclajes de Realidad Aumentada.</p>'
                                }
                            </div>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div class="border rounded-xl p-4">
                                <h5 class="font-semibold text-gray-800 mb-2"><i class="fa-solid fa-calendar-check text-primary mr-1.5"></i> Eventos Asociados (${det.eventos.length})</h5>
                                ${
                                    det.eventos.length
                                        ? `<ul class="space-y-1.5 text-xs">${det.eventos
                                              .map(
                                                  (ev) =>
                                                      `<li class="p-2 bg-gray-50 rounded border"><div class="font-semibold">${escapeHtml(ev.titulo)}</div><div class="text-gray-500">${escapeHtml(ev.tipo_evento)} · ${escapeHtml(ev.fecha_inicio.replace("T", " ").slice(0, 16))}</div></li>`
                                              )
                                              .join("")}</ul>`
                                        : '<p class="text-xs text-gray-400 italic">Sin eventos culturales programados.</p>'
                                }
                            </div>
                            <div class="border rounded-xl p-4">
                                <h5 class="font-semibold text-gray-800 mb-2"><i class="fa-solid fa-route text-primary mr-1.5"></i> Rutas Asociadas (Módulo 2)</h5>
                                ${
                                    det.rutas_m2.length
                                        ? `<ul class="space-y-1 text-xs">${det.rutas_m2
                                              .map(
                                                  (r) =>
                                                      `<li class="p-2 bg-emerald-50 rounded border border-emerald-200">Orden #${r.orden_secuencia}: <strong>${escapeHtml(r.nombre_ruta)}</strong></li>`
                                              )
                                              .join("")}</ul>`
                                        : '<p class="text-xs text-gray-400 italic">Sin rutas asociadas (o Módulo 2 aún no integrado).</p>'
                                }
                            </div>
                        </div>
                    </div>
                `,
            });

            const addCatBtn = body.querySelector("#ficha-add-cat-btn");
            if (addCatBtn) {
                addCatBtn.addEventListener("click", async () => {
                    const idCat = Number(body.querySelector("#ficha-add-cat-sel").value);
                    try {
                        await apiPost("/api/m1/hitos/categorias", {
                            cod_estado: f.cod_estado,
                            cod_municipio: f.cod_municipio,
                            cod_parroquia: f.cod_parroquia,
                            nombre_hito: f.nombre_hito,
                            id_categoria: idCat,
                        });
                        ctx.showToast("Categoría asociada al hito.", "success");
                        tableApi.reload();
                        openFichaIntegral(row);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            }

            body.querySelectorAll("[data-del-cat]").forEach((btn) => {
                btn.addEventListener("click", async () => {
                    try {
                        await apiDelete("/api/m1/hitos/categorias", {
                            cod_estado: f.cod_estado,
                            cod_municipio: f.cod_municipio,
                            cod_parroquia: f.cod_parroquia,
                            nombre_hito: f.nombre_hito,
                            id_categoria: Number(btn.dataset.delCat),
                        });
                        ctx.showToast("Categoría desvinculada.", "success");
                        tableApi.reload();
                        openFichaIntegral(row);
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            });
        } catch (err) {
            ctx.showToast(err.message, "error");
            ctx.closeModal();
        }
    };

    tableApi = createDataTable(container.querySelector("#m1-hitos-table"), {
        endpoint: "/api/m1/hitos",
        defaultSort: "nombre_hito",
        searchPlaceholder: "Buscar hito, descripción, parroquia o categoría...",
        filters: [
            {
                key: "cod_estado",
                label: "Estado",
                placeholder: "Todos los estados",
                options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
            },
            {
                key: "id_categoria",
                label: "Categoría",
                placeholder: "Todas las categorías",
                options: catalogs.categorias.map((c) => ({ value: c.id_categoria, label: c.nombre_categoria })),
            },
            {
                key: "estado_operativo",
                label: "Operatividad",
                placeholder: "Todo estado operativo",
                options: ESTADOS_OPERATIVOS.map((s) => ({ value: s, label: s })),
            },
            {
                key: "estado_conservacion",
                label: "Conservación",
                placeholder: "Toda conservación",
                options: ESTADOS_CONSERVACION.map((s) => ({ value: s, label: s })),
            },
            {
                key: "libre_acceso",
                label: "Acceso",
                placeholder: "Libre o controlado",
                options: [
                    { value: "true", label: "Libre acceso" },
                    { value: "false", label: "Controlado (horario)" },
                ],
            },
        ],
        columns: [
            {
                key: "nombre_hito",
                label: "Hito Turístico",
                sortable: true,
                render: (r) =>
                    `<div class="font-semibold text-gray-900">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.categorias_lista)}</div>`,
            },
            {
                key: "nombre_estado",
                label: "Ubicación",
                sortable: true,
                render: (r) =>
                    `<div class="text-xs text-gray-800 font-medium">${escapeHtml(r.nombre_estado)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_municipio)} &rsaquo; ${escapeHtml(r.nombre_parroquia)}</div>`,
            },
            {
                key: "estado_operativo",
                label: "Operatividad",
                sortable: true,
                render: (r) => badgeOperativo(r.estado_operativo),
            },
            {
                key: "estado_conservacion",
                label: "Conservación",
                sortable: true,
                render: (r) => badgeConservacion(r.estado_conservacion),
            },
            {
                key: "libre_acceso",
                label: "Acceso",
                sortable: true,
                render: (r) =>
                    r.libre_acceso
                        ? '<span class="text-xs text-emerald-700 font-medium">Libre</span>'
                        : `<span class="text-xs text-blue-700 font-medium">Horario (${r.total_horarios})</span>`,
            },
            {
                key: "total_anclajes_ra",
                label: "RA / Ev",
                sortable: true,
                render: (r) =>
                    `<span class="font-mono text-xs text-gray-600">${r.total_anclajes_ra} RA · ${r.total_eventos} Ev</span>`,
            },
        ],
        actions: [
            {
                label: "Ver Ficha Integral",
                icon: "fa-solid fa-eye",
                className: "px-2.5 py-1 text-xs rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                onClick: (r) => openFichaIntegral(r),
            },
            {
                label: "Editar",
                icon: "fa-solid fa-pen",
                visible: () => canEditPatrimonio,
                className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                onClick: (r) => openEditHitoModal(r),
            },
            {
                label: "Eliminar",
                icon: "fa-solid fa-trash",
                visible: () => canEditPatrimonio,
                className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                onClick: async (r) => {
                    if (!confirm(`¿Eliminar el hito "${r.nombre_hito}" de ${r.nombre_parroquia}?`)) return;
                    try {
                        await apiDelete("/api/m1/hitos", {
                            cod_estado: r.cod_estado,
                            cod_municipio: r.cod_municipio,
                            cod_parroquia: r.cod_parroquia,
                            nombre_hito: r.nombre_hito,
                        });
                        ctx.showToast("Hito eliminado correctamente.", "success");
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                        ctx.refreshHealth();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                },
            },
        ],
    });

    container.querySelector("#m1-hito-new-btn").addEventListener("click", openCreateHitoModal);
    container.querySelector("#m1-cat-btn").addEventListener("click", openCategoriasModal);
}

/* ============================================================================
 * SUB-VISTA 3: HORARIOS Y EVENTOS CULTURALES (RF-CRUD-04)
 * ==========================================================================*/
async function renderHorariosEventos(container, ctx) {
    const canEdit = ctx.profile?.perfil === "Admin" || ctx.profile?.perfil === "Ente";
    let activeTab = "horarios";
    let catalogs = await fetchCatalogs();
    let tableApi = null;

    container.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 class="text-xl font-bold text-gray-800">Horarios de Visita y Agenda Cultural</h3>
                    <p class="text-sm text-gray-500">Validación en vivo de solapamientos de turnos, regla RR-M1-02 y regla RN-M1-05 (hitos cerrados).${
                        canEdit ? "" : ' <span class="ml-2 px-2 py-0.5 text-xs rounded bg-gray-100 text-gray-600 border">Modo consulta</span>'
                    }</p>
                </div>
                <div class="${canEdit ? "flex " : "hidden "}flex-wrap items-center gap-2">
                    <button id="m1-demo-rule-btn" class="px-3 py-2 bg-amber-50 border border-amber-300 text-amber-800 rounded-lg hover:bg-amber-100 text-xs font-semibold">
                        <i class="fa-solid fa-flask mr-1"></i> Probar Regla de Trigger
                    </button>
                    <button id="m1-he-new-btn" class="px-4 py-2 bg-secondary text-white rounded-lg hover:bg-emerald-600 shadow-sm text-sm font-medium">
                        <i class="fa-solid fa-plus mr-1.5"></i> Nuevo Horario
                    </button>
                </div>
            </div>

            <div class="flex space-x-2 border-b border-gray-200">
                <button data-tab="horarios" class="he-tab px-4 py-2.5 text-sm font-semibold border-b-2 border-primary text-primary">
                    <i class="fa-regular fa-clock mr-1.5"></i> Horarios por Hito
                </button>
                <button data-tab="eventos" class="he-tab px-4 py-2.5 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700">
                    <i class="fa-solid fa-masks-theater mr-1.5"></i> Agenda de Eventos y Sedes
                </button>
            </div>

            <div id="m1-he-table"></div>
        </div>
    `;

    const tableWrap = container.querySelector("#m1-he-table");
    const newBtn = container.querySelector("#m1-he-new-btn");
    const demoBtn = container.querySelector("#m1-demo-rule-btn");

    const openHorarioModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Turno · ${row.nombre_hito} (${row.dia_semana})` : "Registrar Horario de Hito",
            html: `
                <form id="frm-horario" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Estado</label>
                            <select id="ho-est" name="cod_estado" ${isEdit ? "disabled" : "required"} class="w-full border rounded-lg px-2 py-2 text-sm bg-white"></select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Municipio</label>
                            <select id="ho-mun" name="cod_municipio" ${isEdit ? "disabled" : "required"} class="w-full border rounded-lg px-2 py-2 text-sm bg-white"></select>
                        </div>
                        <div>
                            <label class="block text-xs font-semibold text-gray-600 mb-1">Parroquia</label>
                            <select id="ho-par" name="cod_parroquia" ${isEdit ? "disabled" : "required"} class="w-full border rounded-lg px-2 py-2 text-sm bg-white"></select>
                        </div>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Hito Turístico *</label>
                        <select id="ho-hito" name="nombre_hito" ${isEdit ? "disabled" : "required"} class="w-full border rounded-lg px-3 py-2 text-sm bg-white"></select>
                    </div>
                    <div class="grid grid-cols-3 gap-3">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Día *</label>
                            <select name="dia_semana" ${isEdit ? "disabled" : ""} class="w-full border rounded-lg px-2.5 py-2 text-sm bg-white">
                                ${DIAS_SEMANA.map((d) => `<option value="${d}" ${row?.dia_semana === d ? "selected" : ""}>${d}</option>`).join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Apertura *</label>
                            <input type="time" name="hora_apertura" required value="${row ? row.hora_apertura.slice(0, 5) : "09:00"}"
                                class="w-full border rounded-lg px-2.5 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Cierre *</label>
                            <input type="time" name="hora_cierre" required value="${row ? row.hora_cierre.slice(0, 5) : "16:00"}"
                                class="w-full border rounded-lg px-2.5 py-2 text-sm">
                        </div>
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar Turno</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                populateTerritorioSelects({
                    estSel: body.querySelector("#ho-est"),
                    munSel: body.querySelector("#ho-mun"),
                    parSel: body.querySelector("#ho-par"),
                    hitoSel: body.querySelector("#ho-hito"),
                    catalogs,
                    selected: row || {},
                });
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-horario").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut("/api/m1/horarios", {
                                cod_estado: row.cod_estado,
                                cod_municipio: row.cod_municipio,
                                cod_parroquia: row.cod_parroquia,
                                nombre_hito: row.nombre_hito,
                                dia_semana: row.dia_semana,
                                hora_apertura_actual: row.hora_apertura,
                                hora_apertura_nueva: fd.get("hora_apertura"),
                                hora_cierre: fd.get("hora_cierre"),
                            });
                            ctx.showToast("Horario actualizado.", "success");
                        } else {
                            await apiPost("/api/m1/horarios", {
                                cod_estado: fd.get("cod_estado"),
                                cod_municipio: fd.get("cod_municipio"),
                                cod_parroquia: fd.get("cod_parroquia"),
                                nombre_hito: fd.get("nombre_hito"),
                                dia_semana: fd.get("dia_semana"),
                                hora_apertura: fd.get("hora_apertura"),
                                hora_cierre: fd.get("hora_cierre"),
                            });
                            ctx.showToast("Horario registrado.", "success");
                        }
                        ctx.closeModal();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openEventoModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Evento #${row.id_evento}` : "Programar Evento Cultural (SP_PROGRAMAR_EVENTO_SEDE)",
            wide: true,
            html: `
                <form id="frm-evento" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Título del Evento *</label>
                            <input name="titulo" required maxlength="160" value="${escapeHtml(row?.titulo || "")}"
                                class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Tipo de Evento *</label>
                            <input name="tipo_evento" required maxlength="60" value="${escapeHtml(row?.tipo_evento || "Visita Guiada")}"
                                class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
                        <textarea name="descripcion" required rows="2" class="w-full border rounded-lg px-3 py-2 text-sm">${escapeHtml(row?.descripcion || "")}</textarea>
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Fecha y Hora Inicio *</label>
                            <input type="datetime-local" name="fecha_inicio" required
                                value="${row ? row.fecha_inicio.slice(0, 16) : "2026-12-15T10:00"}"
                                class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Fecha y Hora Fin *</label>
                            <input type="datetime-local" name="fecha_fin" required
                                value="${row ? row.fecha_fin.slice(0, 16) : "2026-12-15T14:00"}"
                                class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    ${
                        !isEdit
                            ? `<div class="p-3 border rounded-lg bg-blue-50/50 border-blue-200 space-y-2">
                                <div class="flex items-center justify-between">
                                    <span class="text-xs font-semibold text-primary">Sede Inicial (Opcional · Valida RN-M1-05 vía SP_PROGRAMAR_EVENTO_SEDE)</span>
                                    <label class="inline-flex items-center text-xs"><input id="ev-inc-sede" type="checkbox" checked class="mr-1.5 rounded"> Asociar sede</label>
                                </div>
                                <div id="ev-sede-wrap" class="grid grid-cols-1 md:grid-cols-4 gap-2">
                                    <select id="ev-est" name="cod_estado" class="border rounded px-2 py-1.5 text-xs bg-white"></select>
                                    <select id="ev-mun" name="cod_municipio" class="border rounded px-2 py-1.5 text-xs bg-white"></select>
                                    <select id="ev-par" name="cod_parroquia" class="border rounded px-2 py-1.5 text-xs bg-white"></select>
                                    <select id="ev-hito" name="nombre_hito" class="border rounded px-2 py-1.5 text-xs bg-white"></select>
                                </div>
                               </div>`
                            : ""
                    }
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Guardar Evento</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                let incSede = null;
                if (!isEdit) {
                    populateTerritorioSelects({
                        estSel: body.querySelector("#ev-est"),
                        munSel: body.querySelector("#ev-mun"),
                        parSel: body.querySelector("#ev-par"),
                        hitoSel: body.querySelector("#ev-hito"),
                        catalogs,
                    });
                    incSede = body.querySelector("#ev-inc-sede");
                    const sedeWrap = body.querySelector("#ev-sede-wrap");
                    incSede.addEventListener("change", () => {
                        sedeWrap.classList.toggle("opacity-40", !incSede.checked);
                        sedeWrap.querySelectorAll("select").forEach((s) => (s.disabled = !incSede.checked));
                    });
                }
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-evento").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m1/eventos/${row.id_evento}`, {
                                titulo: fd.get("titulo"),
                                descripcion: fd.get("descripcion"),
                                tipo_evento: fd.get("tipo_evento"),
                                fecha_inicio: fd.get("fecha_inicio"),
                                fecha_fin: fd.get("fecha_fin"),
                            });
                            ctx.showToast("Evento actualizado.", "success");
                        } else {
                            const withSede = incSede.checked && fd.get("nombre_hito");
                            await apiPost("/api/m1/eventos", {
                                titulo: fd.get("titulo"),
                                descripcion: fd.get("descripcion"),
                                tipo_evento: fd.get("tipo_evento"),
                                fecha_inicio: fd.get("fecha_inicio"),
                                fecha_fin: fd.get("fecha_fin"),
                                cod_estado: withSede ? fd.get("cod_estado") : null,
                                cod_municipio: withSede ? fd.get("cod_municipio") : null,
                                cod_parroquia: withSede ? fd.get("cod_parroquia") : null,
                                nombre_hito: withSede ? fd.get("nombre_hito") : null,
                            });
                            ctx.showToast("Evento programado correctamente.", "success");
                        }
                        ctx.closeModal();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openAdscribirSedeModal = (row) => {
        ctx.openModal({
            title: `Adscribir Sede · ${row.titulo}`,
            html: `
                <form id="frm-sede" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <select id="sd-est" name="cod_estado" required class="border rounded-lg px-2 py-2 text-sm bg-white"></select>
                        <select id="sd-mun" name="cod_municipio" required class="border rounded-lg px-2 py-2 text-sm bg-white"></select>
                        <select id="sd-par" name="cod_parroquia" required class="border rounded-lg px-2 py-2 text-sm bg-white"></select>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Hito Sede *</label>
                        <select id="sd-hito" name="nombre_hito" required class="w-full border rounded-lg px-3 py-2 text-sm bg-white"></select>
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg hover:bg-gray-200">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-blue-900 font-medium">Vincular Sede</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                populateTerritorioSelects({
                    estSel: body.querySelector("#sd-est"),
                    munSel: body.querySelector("#sd-mun"),
                    parSel: body.querySelector("#sd-par"),
                    hitoSel: body.querySelector("#sd-hito"),
                    catalogs,
                });
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-sede").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        await apiPost(`/api/m1/eventos/${row.id_evento}/sedes`, {
                            cod_estado: fd.get("cod_estado"),
                            cod_municipio: fd.get("cod_municipio"),
                            cod_parroquia: fd.get("cod_parroquia"),
                            nombre_hito: fd.get("nombre_hito"),
                        });
                        ctx.showToast("Sede vinculada al evento.", "success");
                        ctx.closeModal();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    function mountTab(tab) {
        activeTab = tab;
        container.querySelectorAll(".he-tab").forEach((b) => {
            const on = b.dataset.tab === tab;
            b.classList.toggle("border-primary", on);
            b.classList.toggle("text-primary", on);
            b.classList.toggle("font-semibold", on);
            b.classList.toggle("border-transparent", !on);
            b.classList.toggle("text-gray-500", !on);
        });

        if (tab === "horarios") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Nuevo Horario';
            demoBtn.innerHTML = '<i class="fa-solid fa-flask mr-1"></i> Demo Solapamiento Horario';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/horarios",
                defaultSort: "nombre_hito",
                searchPlaceholder: "Buscar por hito, estado o parroquia...",
                filters: [
                    {
                        key: "cod_estado",
                        label: "Estado",
                        placeholder: "Todos los estados",
                        options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                    },
                    {
                        key: "dia_semana",
                        label: "Día",
                        placeholder: "Todos los días",
                        options: DIAS_SEMANA.map((d) => ({ value: d, label: d })),
                    },
                ],
                columns: [
                    {
                        key: "nombre_hito",
                        label: "Hito Turístico",
                        sortable: true,
                        render: (r) =>
                            `<div class="font-semibold text-gray-800">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_estado)} &rsaquo; ${escapeHtml(r.nombre_parroquia)}</div>`,
                    },
                    { key: "dia_semana", label: "Día", sortable: true },
                    {
                        key: "hora_apertura",
                        label: "Apertura",
                        sortable: true,
                        cellClass: "font-mono text-gray-700",
                        render: (r) => escapeHtml(String(r.hora_apertura).slice(0, 5)),
                    },
                    {
                        key: "hora_cierre",
                        label: "Cierre",
                        sortable: true,
                        cellClass: "font-mono text-gray-700",
                        render: (r) => escapeHtml(String(r.hora_cierre).slice(0, 5)),
                    },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openHorarioModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar el turno ${r.dia_semana} (${r.hora_apertura.slice(0, 5)}) de "${r.nombre_hito}"?`)) return;
                            try {
                                await apiDelete("/api/m1/horarios", {
                                    cod_estado: r.cod_estado,
                                    cod_municipio: r.cod_municipio,
                                    cod_parroquia: r.cod_parroquia,
                                    nombre_hito: r.nombre_hito,
                                    dia_semana: r.dia_semana,
                                    hora_apertura: r.hora_apertura,
                                });
                                ctx.showToast("Horario eliminado.", "success");
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        } else {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Programar Evento (SP)';
            demoBtn.innerHTML = '<i class="fa-solid fa-flask mr-1"></i> Demo RN-M1-05 (Hito Cerrado)';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/eventos",
                defaultSort: "fecha_inicio",
                searchPlaceholder: "Buscar evento, tipo o hito sede...",
                filters: [
                    {
                        key: "cod_estado",
                        label: "Estado Sede",
                        placeholder: "Todos los estados",
                        options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                    },
                ],
                columns: [
                    {
                        key: "titulo",
                        label: "Evento / Actividad",
                        sortable: true,
                        render: (r) =>
                            `<div class="font-semibold text-gray-900">${escapeHtml(r.titulo)}</div><div class="text-xs text-gray-500">${escapeHtml(r.descripcion)}</div>`,
                    },
                    {
                        key: "tipo_evento",
                        label: "Tipo",
                        sortable: true,
                        render: (r) => `<span class="px-2 py-0.5 text-xs rounded bg-blue-50 text-primary border border-blue-200">${escapeHtml(r.tipo_evento)}</span>`,
                    },
                    {
                        key: "fecha_inicio",
                        label: "Programación",
                        sortable: true,
                        render: (r) =>
                            `<div class="font-mono text-xs">${escapeHtml(r.fecha_inicio.replace("T", " ").slice(0, 16))}</div><div class="font-mono text-xs text-gray-400">al ${escapeHtml(r.fecha_fin.replace("T", " ").slice(0, 16))}</div>`,
                    },
                    {
                        key: "nombre_hito",
                        label: "Sede",
                        sortable: true,
                        render: (r) =>
                            r.nombre_hito
                                ? `<div class="text-xs font-medium text-gray-800">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_estado || "")}</div>`
                                : '<span class="text-xs italic text-gray-400">Sin sede adscrita</span>',
                    },
                ],
                actions: canEdit ? [
                    {
                        label: "Adscribir Sede",
                        icon: "fa-solid fa-location-crosshairs",
                        className: "px-2.5 py-1 text-xs rounded border border-emerald-200 text-emerald-700 hover:bg-emerald-50",
                        onClick: (r) => openAdscribirSedeModal(r),
                    },
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openEventoModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar el evento "${r.titulo}"?`)) return;
                            try {
                                await apiDelete(`/api/m1/eventos/${r.id_evento}`);
                                ctx.showToast("Evento eliminado.", "success");
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        }
    }

    demoBtn.addEventListener("click", async () => {
        if (activeTab === "horarios") {
            try {
                await apiPost("/api/m1/horarios", {
                    cod_estado: "DC",
                    cod_municipio: "LIB",
                    cod_parroquia: "CAT",
                    nombre_hito: "Casa Natal del Libertador",
                    dia_semana: "Martes",
                    hora_apertura: "11:00",
                    hora_cierre: "14:00",
                });
            } catch (err) {
                ctx.showToast(`Trigger PostgreSQL activo: ${err.message}`, "warning");
            }
        } else {
            try {
                await apiPost("/api/m1/eventos/1/sedes", {
                    cod_estado: "BO",
                    cod_municipio: "ANG",
                    cod_parroquia: "CAT",
                    nombre_hito: "Plaza Bolivar",
                });
            } catch (err) {
                ctx.showToast(`Trigger RN-M1-05 activo: ${err.message}`, "warning");
            }
        }
    });

    newBtn.addEventListener("click", () => {
        if (activeTab === "horarios") openHorarioModal(null);
        else openEventoModal(null);
    });

    container.querySelectorAll(".he-tab").forEach((b) => {
        b.addEventListener("click", () => mountTab(b.dataset.tab));
    });

    mountTab("horarios");
}

/* ============================================================================
 * SUB-VISTA 4: REALIDAD AUMENTADA & VISOR PATRIMONIAL (RF-CRUD-03 / RF-VA-01)
 * ==========================================================================*/
const VISOR_PRESETS = [
    { label: "Casco Histórico Caracas", lat: 10.5062, lon: -66.91461, elev: 2.0, extra: 0 },
    { label: "Parque Central / TTC", lat: 10.498125, lon: -66.900155, elev: 1.5, extra: 250 },
    { label: "Panteón Nacional (Caracas)", lat: 10.51176, lon: -66.91144, elev: 4.0, extra: 0 },
    { label: "Centro Histórico Coro", lat: 11.409425, lon: -69.6789, elev: 2.0, extra: 0 },
    { label: "Plaza Bolívar Mérida", lat: 8.59779, lon: -71.1446, elev: 2.5, extra: 0 },
    { label: "Castillo San Antonio Cumaná", lat: 10.46483, lon: -64.17314, elev: 4.5, extra: 0 },
];

function renderCompassSVG(items) {
    const cx = 140;
    const cy = 140;
    const maxRadiusPx = 110;
    const maxDist = Math.max(50, ...items.map((i) => Number(i.distancia_3d_m) || 0));

    const pins = items
        .map((item, idx) => {
            const dist = Number(item.distancia_3d_m) || 0;
            const azDeg = Number(item.azimut) || 0;
            const rad = ((azDeg - 90) * Math.PI) / 180;
            const rPx = Math.min(maxRadiusPx, (dist / maxDist) * (maxRadiusPx - 12));
            const px = cx + rPx * Math.cos(rad);
            const py = cy + rPx * Math.sin(rad);
            return `
                <g>
                    <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#10B981" stroke-width="1.5" stroke-dasharray="3,2" />
                    <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" fill="#1E3A8A" stroke="#F59E0B" stroke-width="2" />
                    <text x="${px.toFixed(1)}" y="${(py + 3).toFixed(1)}" text-anchor="middle" font-size="9" font-weight="bold" fill="#FFFFFF">${idx + 1}</text>
                </g>
            `;
        })
        .join("");

    return `
        <svg viewBox="0 0 280 280" class="w-64 h-64 mx-auto bg-slate-900 rounded-full border-4 border-blue-900 shadow-inner">
            <circle cx="${cx}" cy="${cy}" r="110" fill="none" stroke="#1E40AF" stroke-width="1" stroke-dasharray="4,4"/>
            <circle cx="${cx}" cy="${cy}" r="73" fill="none" stroke="#1E40AF" stroke-width="1" stroke-dasharray="4,4"/>
            <circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="#1E40AF" stroke-width="1" stroke-dasharray="4,4"/>
            <line x1="${cx}" y1="16" x2="${cx}" y2="264" stroke="#334155" stroke-width="1"/>
            <line x1="16" y1="${cy}" x2="264" y2="${cy}" stroke="#334155" stroke-width="1"/>
            <text x="${cx}" y="14" text-anchor="middle" font-size="11" font-weight="bold" fill="#F59E0B">N (0°)</text>
            <text x="270" y="${cy + 4}" text-anchor="end" font-size="10" fill="#94A3B8">E</text>
            <text x="${cx}" y="274" text-anchor="middle" font-size="10" fill="#94A3B8">S</text>
            <text x="10" y="${cy + 4}" text-anchor="start" font-size="10" fill="#94A3B8">O</text>
            ${pins}
            <circle cx="${cx}" cy="${cy}" r="5" fill="#10B981" stroke="#ffffff" stroke-width="2"/>
        </svg>
    `;
}

async function renderRAVisor(container, ctx) {
    const canEdit = ctx.profile?.perfil === "Admin" || ctx.profile?.perfil === "Ente";
    let activeTab = "anclajes";
    let catalogs = await fetchCatalogs();
    let tableApi = null;

    container.innerHTML = `
        <div class="space-y-6">
            <!-- Panel Superior: Visor Patrimonial RA Interactivo -->
            <div class="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-5">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
                    <div>
                        <h3 class="text-lg font-bold text-gray-800"><i class="fa-solid fa-compass text-accent mr-2"></i> Visor Patrimonial de Realidad Aumentada (RF-VA-01)</h3>
                        <p class="text-xs text-gray-500">Calcula distancia geodésica 3D con tipos numéricos primitivos mediante <code>FN_CONSULTAR_RA_CERCANA(lat, lon, elev, extra)</code>.</p>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                        ${VISOR_PRESETS.map(
                            (p, idx) =>
                                `<button type="button" data-preset="${idx}" class="px-2.5 py-1 text-xs rounded-full bg-blue-50 text-primary border border-blue-200 hover:bg-blue-100 font-medium">${escapeHtml(p.label)}</button>`
                        ).join("")}
                    </div>
                </div>

                <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                    <div class="space-y-4">
                        <form id="frm-visor-ra" class="grid grid-cols-2 gap-3 bg-gray-50 p-4 rounded-xl border">
                            <div>
                                <label class="block text-xs font-medium text-gray-600 mb-1">Latitud</label>
                                <input id="vr-lat" type="number" step="0.000001" value="10.506200" class="w-full border rounded px-2.5 py-1.5 text-sm bg-white">
                            </div>
                            <div>
                                <label class="block text-xs font-medium text-gray-600 mb-1">Longitud</label>
                                <input id="vr-lon" type="number" step="0.000001" value="-66.914610" class="w-full border rounded px-2.5 py-1.5 text-sm bg-white">
                            </div>
                            <div>
                                <label class="block text-xs font-medium text-gray-600 mb-1">Elevación usuario (m)</label>
                                <input id="vr-elev" type="number" step="0.01" min="0" value="2.00" class="w-full border rounded px-2.5 py-1.5 text-sm bg-white">
                            </div>
                            <div>
                                <label class="block text-xs font-medium text-gray-600 mb-1">Radio extra (m)</label>
                                <input id="vr-extra" type="number" step="10" min="0" value="0" class="w-full border rounded px-2.5 py-1.5 text-sm bg-white">
                            </div>
                            <button type="submit" class="col-span-2 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-blue-900">
                                <i class="fa-solid fa-satellite-dish mr-1.5"></i> Escanear Anclajes RA Cercanos
                            </button>
                        </form>
                        <div id="vr-radar-wrap" class="text-center"></div>
                    </div>

                    <div id="vr-results-wrap" class="lg:col-span-2 space-y-3"></div>
                </div>
            </div>

            <!-- Panel Inferior: CRUD Recursos 3D y Puntos de Anclaje -->
            <div class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex space-x-2 border-b border-gray-200 flex-1">
                        <button data-tab="anclajes" class="ra-tab px-4 py-2.5 text-sm font-semibold border-b-2 border-primary text-primary">
                            <i class="fa-solid fa-location-pin mr-1.5"></i> Puntos de Anclaje RA
                        </button>
                        <button data-tab="recursos" class="ra-tab px-4 py-2.5 text-sm font-medium border-b-2 border-transparent text-gray-500 hover:text-gray-700">
                            <i class="fa-solid fa-cubes mr-1.5"></i> Catálogo de Recursos 3D
                        </button>
                    </div>
                    <button id="m1-ra-new-btn" class="${canEdit ? "" : "hidden "}px-4 py-2 bg-secondary text-white rounded-lg hover:bg-emerald-600 shadow-sm text-sm font-medium">
                        <i class="fa-solid fa-plus mr-1.5"></i> Nuevo Anclaje RA
                    </button>
                </div>
                <div id="m1-ra-table"></div>
            </div>
        </div>
    `;

    async function runVisorScan() {
        const lat = Number(container.querySelector("#vr-lat").value);
        const lon = Number(container.querySelector("#vr-lon").value);
        const elev = Number(container.querySelector("#vr-elev").value);
        const extra = Number(container.querySelector("#vr-extra").value);
        const resultsWrap = container.querySelector("#vr-results-wrap");
        const radarWrap = container.querySelector("#vr-radar-wrap");

        resultsWrap.innerHTML = '<div class="py-10 text-center text-gray-400"><i class="fa-solid fa-spinner fa-spin mr-2"></i> Calculando distancias 3D en PostgreSQL...</div>';
        try {
            const res = await apiGet("/api/m1/visor-ra", {
                latitud: lat,
                longitud: lon,
                elevacion: elev,
                radio_extra_m: extra,
            });
            const items = res.items || [];
            radarWrap.innerHTML = renderCompassSVG(items) + `<p class="text-xs text-gray-500 mt-2">${items.length} anclaje(s) dentro del umbral de activación</p>`;

            if (items.length === 0) {
                resultsWrap.innerHTML = `
                    <div class="p-8 bg-gray-50 border rounded-xl text-center text-gray-500 text-sm">
                        No hay anclajes activos dentro de su radio de activación desde estas coordenadas. Pruebe aumentar el <strong>Radio extra (m)</strong> o elegir otro preset venezolano.
                    </div>
                `;
                return;
            }

            resultsWrap.innerHTML = items
                .map(
                    (it, idx) => `
                    <div class="border rounded-xl p-4 bg-gradient-to-r from-white to-blue-50/30 hover:border-primary transition-colors">
                        <div class="flex flex-wrap items-start justify-between gap-2">
                            <div class="flex items-center space-x-2.5">
                                <span class="w-6 h-6 rounded-full bg-primary text-accent font-bold text-xs flex items-center justify-center shrink-0">${idx + 1}</span>
                                <div>
                                    <h4 class="font-bold text-gray-900 text-sm">${escapeHtml(it.cod_recurso_3d)} · <span class="text-primary">${escapeHtml(it.nombre_hito)}</span></h4>
                                    <p class="text-xs text-gray-500">${escapeHtml(it.tipo_recurso)} · ${escapeHtml(it.nombre_estado)} &rsaquo; ${escapeHtml(it.nombre_parroquia)}</p>
                                </div>
                            </div>
                            <span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-mono text-xs font-bold">
                                ${it.distancia_3d_m} m (3D)
                            </span>
                        </div>
                        <p class="text-xs text-gray-600 mt-2">${escapeHtml(it.descripcion_recurso)}</p>
                        <div class="mt-3 pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600 font-mono">
                            <span>Azimut: <strong>${it.azimut}&deg;</strong> · Incl: <strong>${it.inclinacion}&deg;</strong> · Rot: <strong>${it.rotacion}&deg;</strong> · Escala: <strong>${it.escala}x</strong> · Radio: <strong>${it.radio_activacion_m}m</strong></span>
                            <a href="${escapeHtml(it.hipervinculo_info)}" target="_blank" rel="noopener" class="font-sans text-primary hover:underline font-medium">
                                <i class="fa-solid fa-up-right-from-square mr-1"></i> Ficha 3D
                            </a>
                        </div>
                    </div>
                `
                )
                .join("");
        } catch (err) {
            ctx.showToast(err.message, "error");
        }
    }

    container.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.addEventListener("click", () => {
            const p = VISOR_PRESETS[Number(btn.dataset.preset)];
            container.querySelector("#vr-lat").value = p.lat;
            container.querySelector("#vr-lon").value = p.lon;
            container.querySelector("#vr-elev").value = p.elev;
            container.querySelector("#vr-extra").value = p.extra;
            runVisorScan();
        });
    });

    container.querySelector("#frm-visor-ra").addEventListener("submit", (e) => {
        e.preventDefault();
        runVisorScan();
    });

    const openRecursoModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Recurso 3D · ${row.cod_recurso_3d}` : "Nuevo Recurso 3D",
            html: `
                <form id="frm-rec" class="space-y-4">
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Código Único Recurso 3D *</label>
                        <input name="cod_recurso_3d" value="${escapeHtml(row?.cod_recurso_3d || "")}" ${isEdit ? "readonly" : "required"}
                            maxlength="40" placeholder="Ej. MOD3D_ARCO_CARABOBO"
                            class="w-full border rounded-lg px-3 py-2 text-sm uppercase ${isEdit ? "bg-gray-100" : ""}">
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Tipo de Recurso *</label>
                        <select name="tipo_recurso" class="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                            ${TIPOS_RECURSO_3D.map((t) => `<option value="${t}" ${row?.tipo_recurso === t ? "selected" : ""}>${t}</option>`).join("")}
                        </select>
                    </div>
                    <div>
                        <label class="block text-sm font-medium text-gray-700 mb-1">Descripción *</label>
                        <textarea name="descripcion" required rows="3" class="w-full border rounded-lg px-3 py-2 text-sm">${escapeHtml(row?.descripcion || "")}</textarea>
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-medium">Guardar</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-rec").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m1/recursos-3d/${encodeURIComponent(row.cod_recurso_3d)}`, {
                                tipo_recurso: fd.get("tipo_recurso"),
                                descripcion: fd.get("descripcion"),
                            });
                            ctx.showToast("Recurso 3D actualizado.", "success");
                        } else {
                            await apiPost("/api/m1/recursos-3d", {
                                cod_recurso_3d: fd.get("cod_recurso_3d"),
                                tipo_recurso: fd.get("tipo_recurso"),
                                descripcion: fd.get("descripcion"),
                            });
                            ctx.showToast("Recurso 3D registrado.", "success");
                        }
                        ctx.closeModal();
                        catalogs = await fetchCatalogs();
                        tableApi.reload();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const openAnclajeModal = (row = null) => {
        const isEdit = Boolean(row);
        ctx.openModal({
            title: isEdit ? `Editar Anclaje RA #${row.id_anclaje}` : "Anclar Recurso 3D (SP_CLONAR_RECURSO_ANCLAJE)",
            wide: true,
            html: `
                <form id="frm-anclaje" class="space-y-4">
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Recurso 3D *</label>
                            <select name="cod_recurso_3d" required class="w-full border rounded-lg px-3 py-2 text-sm bg-white">
                                ${catalogs.recursos
                                    .map(
                                        (r) =>
                                            `<option value="${escapeHtml(r.cod_recurso_3d)}" ${row?.cod_recurso_3d === r.cod_recurso_3d ? "selected" : ""}>${escapeHtml(r.cod_recurso_3d)} (${escapeHtml(r.tipo_recurso)})</option>`
                                    )
                                    .join("")}
                            </select>
                        </div>
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Hipervínculo Informativo *</label>
                            <input name="hipervinculo_info" required value="${escapeHtml(row?.hipervinculo_info || "https://rutasvenezuela.ve/ar/nuevo")}"
                                class="w-full border rounded-lg px-3 py-2 text-sm">
                        </div>
                    </div>
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
                        <select id="an-est" name="cod_estado" class="border rounded px-2 py-2 text-xs bg-white"></select>
                        <select id="an-mun" name="cod_municipio" class="border rounded px-2 py-2 text-xs bg-white"></select>
                        <select id="an-par" name="cod_parroquia" class="border rounded px-2 py-2 text-xs bg-white"></select>
                        <select id="an-hito" name="nombre_hito" class="border rounded px-2 py-2 text-xs bg-white"></select>
                    </div>
                    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 bg-gray-50 p-3 rounded-lg border">
                        <div><label class="block text-xs text-gray-600">Latitud</label><input type="number" step="0.000001" name="latitud" required value="${row?.latitud ?? 10.50625}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Longitud</label><input type="number" step="0.000001" name="longitud" required value="${row?.longitud ?? -66.91465}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Altitud suelo (m)</label><input type="number" step="0.01" min="0" name="altitud_suelo" required value="${row?.altitud_suelo ?? 2.0}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Radio activación (m)</label><input type="number" step="1" min="1" name="radio_activacion_m" required value="${row?.radio_activacion_m ?? 150}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Azimut [0, 360)</label><input type="number" step="0.01" name="azimut" required value="${row?.azimut ?? 90}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Inclinación [-90, 90]</label><input type="number" step="0.01" name="inclinacion" required value="${row?.inclinacion ?? 0}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Rotación [0, 360)</label><input type="number" step="0.01" name="rotacion" required value="${row?.rotacion ?? 0}" class="w-full border rounded px-2 py-1 text-sm"></div>
                        <div><label class="block text-xs text-gray-600">Escala (&gt; 0)</label><input type="number" step="0.001" name="escala" required value="${row?.escala ?? 1.0}" class="w-full border rounded px-2 py-1 text-sm"></div>
                    </div>
                    <div class="flex justify-end space-x-2 pt-3 border-t">
                        <button type="button" id="btn-cancel-modal" class="px-4 py-2 text-sm bg-gray-100 rounded-lg">Cancelar</button>
                        <button type="submit" class="px-4 py-2 text-sm bg-primary text-white rounded-lg font-medium">Guardar Anclaje RA</button>
                    </div>
                </form>
            `,
            onRender: (body) => {
                populateTerritorioSelects({
                    estSel: body.querySelector("#an-est"),
                    munSel: body.querySelector("#an-mun"),
                    parSel: body.querySelector("#an-par"),
                    hitoSel: body.querySelector("#an-hito"),
                    catalogs,
                    selected: row || {},
                });
                body.querySelector("#btn-cancel-modal").addEventListener("click", ctx.closeModal);
                body.querySelector("#frm-anclaje").addEventListener("submit", async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.target);
                    const payload = {
                        cod_recurso_3d: fd.get("cod_recurso_3d"),
                        cod_estado: fd.get("cod_estado"),
                        cod_municipio: fd.get("cod_municipio"),
                        cod_parroquia: fd.get("cod_parroquia"),
                        nombre_hito: fd.get("nombre_hito"),
                        latitud: Number(fd.get("latitud")),
                        longitud: Number(fd.get("longitud")),
                        altitud_suelo: Number(fd.get("altitud_suelo")),
                        azimut: Number(fd.get("azimut")),
                        inclinacion: Number(fd.get("inclinacion")),
                        rotacion: Number(fd.get("rotacion")),
                        radio_activacion_m: Number(fd.get("radio_activacion_m")),
                        escala: Number(fd.get("escala")),
                        hipervinculo_info: fd.get("hipervinculo_info"),
                    };
                    try {
                        if (isEdit) {
                            await apiPut(`/api/m1/anclajes-ra/${row.id_anclaje}`, payload);
                            ctx.showToast("Punto de anclaje RA actualizado.", "success");
                        } else {
                            await apiPost("/api/m1/anclajes-ra", payload);
                            ctx.showToast("Anclaje RA creado con SP_CLONAR_RECURSO_ANCLAJE.", "success");
                        }
                        ctx.closeModal();
                        tableApi.reload();
                        runVisorScan();
                    } catch (err) {
                        ctx.showToast(err.message, "error");
                    }
                });
            },
        });
    };

    const tableWrap = container.querySelector("#m1-ra-table");
    const newBtn = container.querySelector("#m1-ra-new-btn");

    function mountTab(tab) {
        activeTab = tab;
        container.querySelectorAll(".ra-tab").forEach((b) => {
            const on = b.dataset.tab === tab;
            b.classList.toggle("border-primary", on);
            b.classList.toggle("text-primary", on);
            b.classList.toggle("font-semibold", on);
            b.classList.toggle("border-transparent", !on);
            b.classList.toggle("text-gray-500", !on);
        });

        if (tab === "anclajes") {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Anclar Recurso RA (SP)';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/anclajes-ra",
                defaultSort: "id_anclaje",
                searchPlaceholder: "Buscar anclaje por hito, código 3D o estado...",
                filters: [
                    {
                        key: "cod_estado",
                        label: "Estado",
                        placeholder: "Todos los estados",
                        options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                    },
                    {
                        key: "tipo_recurso",
                        label: "Tipo 3D",
                        placeholder: "Todos los tipos 3D",
                        options: TIPOS_RECURSO_3D.map((t) => ({ value: t, label: t })),
                    },
                ],
                columns: [
                    { key: "id_anclaje", label: "ID", sortable: true, cellClass: "font-mono text-xs text-gray-500" },
                    {
                        key: "cod_recurso_3d",
                        label: "Recurso 3D",
                        sortable: true,
                        render: (r) =>
                            `<div class="font-mono font-semibold text-primary text-xs">${escapeHtml(r.cod_recurso_3d)}</div><div class="text-xs text-gray-500">${escapeHtml(r.tipo_recurso)}</div>`,
                    },
                    {
                        key: "nombre_hito",
                        label: "Hito Anclado",
                        sortable: true,
                        render: (r) =>
                            `<div class="font-medium text-gray-800">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_estado)} &rsaquo; ${escapeHtml(r.nombre_parroquia)}</div>`,
                    },
                    {
                        key: "azimut",
                        label: "Orientación 3D",
                        sortable: true,
                        render: (r) =>
                            `<span class="font-mono text-xs">Az ${r.azimut}&deg; · Inc ${r.inclinacion}&deg; · Esc ${r.escala}x</span>`,
                    },
                    {
                        key: "radio_activacion_m",
                        label: "Radio",
                        sortable: true,
                        render: (r) => `<span class="font-mono text-xs font-semibold">${r.radio_activacion_m} m</span>`,
                    },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openAnclajeModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar anclaje RA #${r.id_anclaje} de "${r.nombre_hito}"?`)) return;
                            try {
                                await apiDelete(`/api/m1/anclajes-ra/${r.id_anclaje}`);
                                ctx.showToast("Anclaje eliminado.", "success");
                                tableApi.reload();
                                runVisorScan();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        } else {
            newBtn.innerHTML = '<i class="fa-solid fa-plus mr-1.5"></i> Nuevo Recurso 3D';
            tableApi = createDataTable(tableWrap, {
                endpoint: "/api/m1/recursos-3d",
                defaultSort: "cod_recurso_3d",
                searchPlaceholder: "Buscar recurso 3D por código o descripción...",
                filters: [
                    {
                        key: "tipo_recurso",
                        label: "Tipo",
                        placeholder: "Todos los tipos",
                        options: TIPOS_RECURSO_3D.map((t) => ({ value: t, label: t })),
                    },
                ],
                columns: [
                    { key: "cod_recurso_3d", label: "Código Recurso", sortable: true, cellClass: "font-mono font-semibold text-primary" },
                    { key: "tipo_recurso", label: "Tipo", sortable: true },
                    { key: "descripcion", label: "Descripción", sortable: false },
                ],
                actions: canEdit ? [
                    {
                        label: "Editar",
                        icon: "fa-solid fa-pen",
                        className: "px-2.5 py-1 text-xs rounded border border-blue-200 text-primary hover:bg-blue-50",
                        onClick: (r) => openRecursoModal(r),
                    },
                    {
                        label: "Eliminar",
                        icon: "fa-solid fa-trash",
                        className: "px-2.5 py-1 text-xs rounded border border-red-200 text-red-600 hover:bg-red-50",
                        onClick: async (r) => {
                            if (!confirm(`¿Eliminar Recurso 3D "${r.cod_recurso_3d}"?`)) return;
                            try {
                                await apiDelete(`/api/m1/recursos-3d/${encodeURIComponent(r.cod_recurso_3d)}`);
                                ctx.showToast("Recurso 3D eliminado.", "success");
                                catalogs = await fetchCatalogs();
                                tableApi.reload();
                            } catch (err) {
                                ctx.showToast(err.message, "error");
                            }
                        },
                    },
                ] : [],
            });
        }
    }

    newBtn.addEventListener("click", () => {
        if (activeTab === "anclajes") openAnclajeModal(null);
        else openRecursoModal(null);
    });
    container.querySelectorAll(".ra-tab").forEach((b) => {
        b.addEventListener("click", () => mountTab(b.dataset.tab));
    });

    runVisorScan();
    mountTab("anclajes");
}

/* ============================================================================
 * SUB-VISTA 5: REPORTE ESTRATÉGICO M1 + CONSULTA PATRIMONIAL FINES DE SEMANA
 * ==========================================================================*/
async function renderReportes(container, ctx) {
    const canSeeStrategicReport = ctx.profile?.perfil === "Admin" || ctx.profile?.perfil === "Ente";
    const catalogs = await fetchCatalogs();

    container.innerHTML = `
        <div class="space-y-8">
            <div class="print-only border-b-2 border-primary pb-4 mb-4">
                <h1 class="text-2xl font-bold text-primary">Rutas Venezuela — Inventario Patrimonial y Estado de Conservación (M1)</h1>
                <p class="text-xs text-gray-600">Responsable Módulo 1: José Alejandro Montes de Oca Tineo (C.I. 31.066.053) · Generado desde vista VW_M1_INVENTARIO_PATRIMONIAL</p>
            </div>

            ${
                canSeeStrategicReport
                    ? `<div class="flex flex-wrap items-center justify-between gap-4 no-print">
                        <div>
                            <h3 class="text-xl font-bold text-gray-800">Reporte Estratégico: Inventario Patrimonial y Conservación</h3>
                            <p class="text-sm text-gray-500">KPIs en vivo vía <code>FN_RESUMEN_CONSERVACION_ESTADO</code> · Plantilla Jaspersoft: <code>reports/01_m1_inventario_patrimonial.jrxml</code></p>
                        </div>
                        <div class="flex items-center space-x-2">
                            <button id="rep-csv-btn" class="px-4 py-2 bg-secondary text-white rounded-lg hover:bg-emerald-600 shadow-sm text-sm font-medium">
                                <i class="fa-solid fa-file-csv mr-1.5"></i> Exportar CSV
                            </button>
                            <button id="rep-print-btn" class="px-4 py-2 bg-primary text-white rounded-lg hover:bg-blue-900 shadow-sm text-sm font-medium">
                                <i class="fa-solid fa-print mr-1.5"></i> Imprimir / PDF
                            </button>
                        </div>
                    </div>
                    <div id="rep-kpis" class="grid grid-cols-2 md:grid-cols-4 gap-4"></div>
                    <div id="rep-main-table"></div>`
                    : `<div class="p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm text-primary">
                        <i class="fa-solid fa-circle-info mr-1.5"></i> El <strong>Reporte Estratégico de Inventario y Conservación</strong> está reservado a perfiles institucionales (Ente Público / Administración). A continuación puedes consultar los monumentos disponibles para fines de semana.
                       </div>`
            }

            <!-- Consulta Patrimonial M1: Monumentos históricos no libre acceso en fines de semana -->
            <div class="space-y-3 pt-4 border-t border-gray-200">
                <div>
                    <h4 class="text-lg font-bold text-gray-800"><i class="fa-solid fa-monument text-primary mr-2"></i> Consulta Patrimonial M1: Monumentos No Libres Disponibles Fines de Semana</h4>
                    <p class="text-xs text-gray-500">Fuente: <code>VW_M1_CONSULTA_PATRIMONIAL_FDS</code> (Monumento Histórico + acceso controlado + Sábado/Domingo).</p>
                </div>
                <div id="rep-fds-table"></div>
            </div>
        </div>
    `;

    const kpiWrap = container.querySelector("#rep-kpis");
    function renderKPIs(k) {
        if (!k || !kpiWrap) return;
        kpiWrap.innerHTML = `
            <div class="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                <p class="text-xs text-gray-500 uppercase font-semibold">Total Hitos Evaluados</p>
                <p class="text-2xl font-bold text-primary mt-1">${k.total_hitos}</p>
            </div>
            <div class="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                <p class="text-xs text-gray-500 uppercase font-semibold">Disponibles / Operativos</p>
                <p class="text-2xl font-bold text-emerald-600 mt-1">${k.disponibles}</p>
            </div>
            <div class="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                <p class="text-xs text-gray-500 uppercase font-semibold">En Restauración / Clausura</p>
                <p class="text-2xl font-bold text-amber-600 mt-1">${k.en_restauracion + k.clausurados_temp + k.cerrados_perm}</p>
            </div>
            <div class="bg-white p-4 rounded-xl border border-gray-200 shadow-xs">
                <p class="text-xs text-gray-500 uppercase font-semibold">Alerta Conservación (Det./Crít.)</p>
                <p class="text-2xl font-bold text-red-600 mt-1">${k.deteriorados_o_criticos} <span class="text-sm font-medium text-gray-500">(${k.porcentaje_alerta}%)</span></p>
            </div>
        `;
    }

    let repTable = null;
    if (canSeeStrategicReport) {
        repTable = createDataTable(container.querySelector("#rep-main-table"), {
            endpoint: "/api/m1/reportes/inventario-patrimonial",
            defaultSort: "nombre_estado",
            searchPlaceholder: "Buscar hito, territorio o categoría en inventario...",
            filters: [
                {
                    key: "cod_estado",
                    label: "Estado",
                    placeholder: "Todos los estados",
                    options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
                },
                {
                    key: "id_categoria",
                    label: "Categoría",
                    placeholder: "Todas las categorías",
                    options: catalogs.categorias.map((c) => ({ value: c.id_categoria, label: c.nombre_categoria })),
                },
                {
                    key: "estado_operativo",
                    label: "Operatividad",
                    placeholder: "Todo estado operativo",
                    options: ESTADOS_OPERATIVOS.map((s) => ({ value: s, label: s })),
                },
                {
                    key: "estado_conservacion",
                    label: "Conservación",
                    placeholder: "Toda conservación",
                    options: ESTADOS_CONSERVACION.map((s) => ({ value: s, label: s })),
                },
            ],
            columns: [
                { key: "nombre_estado", label: "Estado", sortable: true },
                {
                    key: "nombre_hito",
                    label: "Hito Turístico",
                    sortable: true,
                    render: (r) =>
                        `<div class="font-semibold text-gray-900">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_municipio)} &rsaquo; ${escapeHtml(r.nombre_parroquia)}</div>`,
                },
                { key: "categorias_lista", label: "Categorías", sortable: false, cellClass: "text-xs text-gray-600" },
                {
                    key: "estado_operativo",
                    label: "Operatividad",
                    sortable: true,
                    render: (r) => badgeOperativo(r.estado_operativo),
                },
                {
                    key: "estado_conservacion",
                    label: "Conservación",
                    sortable: true,
                    render: (r) => badgeConservacion(r.estado_conservacion),
                },
                { key: "libre_acceso_texto", label: "Libre", sortable: true, cellClass: "text-center font-medium" },
                { key: "elevacion", label: "Elev. (m)", sortable: true, cellClass: "font-mono text-xs text-right" },
            ],
            onData: (data) => renderKPIs(data.kpis),
            onError: (err) => ctx.showToast(err.message, "error"),
        });

        container.querySelector("#rep-csv-btn").addEventListener("click", async () => {
            try {
                await apiDownload(
                    "/api/m1/reportes/inventario-patrimonial/csv",
                    repTable.getParams(),
                    "inventario_patrimonial_m1.csv"
                );
            } catch (err) {
                ctx.showToast(err.message, "error");
            }
        });

        container.querySelector("#rep-print-btn").addEventListener("click", () => {
            window.print();
        });
    }

    createDataTable(container.querySelector("#rep-fds-table"), {
        endpoint: "/api/m1/consultas/patrimonial-fds",
        defaultSort: "nombre_hito",
        searchPlaceholder: "Buscar monumento histórico disponible fin de semana...",
        filters: [
            {
                key: "cod_estado",
                label: "Estado",
                placeholder: "Todos los estados",
                options: catalogs.estados.map((e) => ({ value: e.cod_estado, label: e.nombre_estado })),
            },
            {
                key: "dia_semana",
                label: "Día FDS",
                placeholder: "Sábado o Domingo",
                options: [
                    { value: "Sabado", label: "Sábado" },
                    { value: "Domingo", label: "Domingo" },
                ],
            },
        ],
        columns: [
            { key: "nombre_estado", label: "Estado", sortable: true },
            {
                key: "nombre_hito",
                label: "Monumento Histórico",
                sortable: true,
                render: (r) =>
                    `<div class="font-semibold text-gray-800">${escapeHtml(r.nombre_hito)}</div><div class="text-xs text-gray-500">${escapeHtml(r.nombre_municipio)} &rsaquo; ${escapeHtml(r.nombre_parroquia)}</div>`,
            },
            {
                key: "estado_conservacion",
                label: "Conservación",
                sortable: true,
                render: (r) => badgeConservacion(r.estado_conservacion),
            },
            { key: "dia_semana", label: "Día", sortable: true, cellClass: "font-medium" },
            {
                key: "hora_apertura",
                label: "Horario FDS",
                sortable: true,
                render: (r) =>
                    `<span class="font-mono text-xs">${escapeHtml(String(r.hora_apertura).slice(0, 5))} - ${escapeHtml(String(r.hora_cierre).slice(0, 5))}</span>`,
            },
        ],
    });
}
