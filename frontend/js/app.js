/**
 * ============================================================================
 * Archivo: frontend/js/app.js
 * Módulo: Base común (Paso 0 + Login Unificado y Enrutador por Roles)
 * Descripción: Gestiona la autenticación contra /api/auth/*, el menú dinámico
 *              por perfil PostgreSQL (Admin, Ente, Visitante, Guia, Comercio),
 *              Módulo 1, explorador integrado de Módulo 2 y portal Módulo 3.
 * ============================================================================
 */
import { apiDownload, apiGet, apiPost, clearToken, escapeHtml, getToken, setToken } from "./api.js";
import { createDataTable } from "./components/dataTable.js";
import { renderM1Route } from "./modules/m1_patrimonio.js";

const ROUTE_META = {
    "m1-territorio": {
        title: "Módulo 1 · Territorio Jerárquico (RF-CRUD-01)",
        subtitle: "Estados, Municipios y Parroquias con soporte de homonimia territorial",
    },
    "m1-hitos": {
        title: "Módulo 1 · Hitos Turísticos (RF-CRUD-02)",
        subtitle: "Registro atómico (SP_REGISTRAR_HITO_COMPLETO), categorías, coordenadas 3D y Ficha Integral",
    },
    "m1-horarios-eventos": {
        title: "Módulo 1 · Horarios y Eventos Culturales (RF-CRUD-04)",
        subtitle: "Validación automática de no solapamiento, RR-M1-02 y regla RN-M1-05",
    },
    "m1-ra-visor": {
        title: "Módulo 1 · Realidad Aumentada & Visor Patrimonial (RF-CRUD-03 / RF-VA-01)",
        subtitle: "Catálogo de Recursos 3D, anclajes RA y cálculo geodésico 3D (FN_CONSULTAR_RA_CERCANA)",
    },
    "m1-reportes": {
        title: "Módulo 1 · Reporte Estratégico y Consulta Patrimonial",
        subtitle: "Inventario Patrimonial y Estado de Conservación + Monumentos Fines de Semana",
    },
    "m2-explorar": {
        title: "Módulo 2 · Infraestructura Vial, Rutas y Aforo",
        subtitle: "Consulta integrada de la API REST de Módulo 2 (Rutas, Paradas, Tramos, Movilidad Accesible)",
    },
    "m3-portal": {
        title: "Módulo 3 · Experiencias, Credenciales, Incidencias y Actores",
        subtitle: "Portal transaccional de Módulo 3 conectado automáticamente con tu sesión activa",
    },
};

const ROLE_LABELS = {
    Admin: "Admin / Dev (Global)",
    Ente: "Ente Público",
    Visitante: "Visitante",
    Guia: "Guía Turístico",
    Comercio: "Comercio Aliado",
};

const DEMO_USERS = {
    Admin: { tipo_actor: "Ente", identificador: "G-99000004-0", complemento: "", contrasena: "RutasDemo2026!" },
    Ente: { tipo_actor: "Ente", identificador: "G-99000001-0", complemento: "", contrasena: "RutasDemo2026!" },
    Visitante: { tipo_actor: "Visitante", identificador: "V-90000001", complemento: "Cedula", contrasena: "RutasDemo2026!" },
    Guia: { tipo_actor: "Guia", identificador: "RTN-DEMO-1", complemento: "LIC-DEMO-1", contrasena: "RutasDemo2026!" },
    Comercio: { tipo_actor: "Comercio", identificador: "J-99000001-0", complemento: "", contrasena: "RutasDemo2026!" },
};

let currentProfile = null;

export function showToast(message, type = "info") {
    const container = document.getElementById("toast-container");
    const styles = {
        success: "bg-emerald-600 text-white border-emerald-700",
        error: "bg-red-600 text-white border-red-700",
        warning: "bg-amber-500 text-white border-amber-600",
        info: "bg-primary text-white border-blue-900",
    };
    const icons = {
        success: "fa-circle-check",
        error: "fa-triangle-exclamation",
        warning: "fa-circle-info",
        info: "fa-circle-info",
    };
    const div = document.createElement("div");
    div.className = `pointer-events-auto flex items-start space-x-3 px-4 py-3 rounded-xl shadow-lg border text-sm transition-all ${styles[type] || styles.info}`;
    div.innerHTML = `
        <i class="fa-solid ${icons[type] || icons.info} mt-0.5 shrink-0"></i>
        <div class="flex-1 break-words">${escapeHtml(message)}</div>
        <button type="button" class="opacity-80 hover:opacity-100 ml-2">&times;</button>
    `;
    div.querySelector("button").addEventListener("click", () => div.remove());
    container.appendChild(div);
    setTimeout(() => div.remove(), 6000);
}

export function openModal({ title, html, wide = false, onRender = null }) {
    const modal = document.getElementById("app-modal");
    const dialog = document.getElementById("app-modal-dialog");
    const titleEl = document.getElementById("app-modal-title");
    const bodyEl = document.getElementById("app-modal-body");

    dialog.classList.toggle("max-w-4xl", wide);
    dialog.classList.toggle("max-w-2xl", !wide);
    titleEl.textContent = title;
    bodyEl.innerHTML = html;
    modal.classList.remove("hidden");

    if (typeof onRender === "function") {
        onRender(bodyEl);
    }
    return bodyEl;
}

export function closeModal() {
    document.getElementById("app-modal").classList.add("hidden");
    document.getElementById("app-modal-body").innerHTML = "";
}

async function checkHealth() {
    const badge = document.getElementById("db-status-badge");
    try {
        const res = await apiGet("/api/health");
        badge.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span>BD activa (${res.hitos_registrados} hitos · ${res.rutas_registradas} rutas)</span>
        `;
    } catch {
        badge.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-red-400"></span>
            <span>Sin conexión a BD</span>
        `;
    }
}

function renderM2Explorer(container, ctx) {
    const canSeeReport = ctx.profile?.perfil === "Admin" || ctx.profile?.perfil === "Ente";
    let activeTab = "rutas";

    container.innerHTML = `
        <div class="space-y-6">
            <div class="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 class="text-xl font-bold text-gray-800">Explorador Integrado de Módulo 2 (Infraestructura y Rutas)</h3>
                    <p class="text-sm text-gray-500">Consulta directa de la API REST de Andrea Gamarra (<code>/api/m2/*</code>) gobernada por tu rol activo.</p>
                </div>
                ${
                    canSeeReport
                        ? `<button id="m2-rep-csv-btn" class="px-4 py-2 bg-secondary text-white rounded-lg hover:bg-emerald-600 shadow-sm text-sm font-medium">
                            <i class="fa-solid fa-file-csv mr-1.5"></i> Exportar Conectividad CSV
                           </button>`
                        : ""
                }
            </div>
            <div class="flex flex-wrap gap-2 border-b border-gray-200">
                <button data-m2tab="rutas" class="m2-tab px-4 py-2 text-sm font-semibold border-b-2 border-primary text-primary">Rutas</button>
                <button data-m2tab="paradas" class="m2-tab px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500">Paradas</button>
                <button data-m2tab="tramos" class="m2-tab px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500">Tramos Viales</button>
                <button data-m2tab="accesible" class="m2-tab px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500">Movilidad Accesible</button>
                ${
                    canSeeReport
                        ? '<button data-m2tab="reporte" class="m2-tab px-4 py-2 text-sm font-medium border-b-2 border-transparent text-gray-500">Reporte Conectividad y Aforo</button>'
                        : ""
                }
            </div>
            <div id="m2-exp-table"></div>
        </div>
    `;

    const tableWrap = container.querySelector("#m2-exp-table");

    function mountM2(tab) {
        activeTab = tab;
        container.querySelectorAll(".m2-tab").forEach((b) => {
            const on = b.dataset.m2tab === tab;
            b.classList.toggle("border-primary", on);
            b.classList.toggle("text-primary", on);
            b.classList.toggle("font-semibold", on);
            b.classList.toggle("border-transparent", !on);
            b.classList.toggle("text-gray-500", !on);
        });

        if (tab === "rutas") {
            createDataTable(tableWrap, {
                endpoint: "/api/m2/rutas",
                defaultSort: "nombre_ruta",
                searchPlaceholder: "Buscar ruta por nombre, municipio o dificultad...",
                columns: [
                    { key: "nombre_ruta", label: "Ruta Turística", sortable: true, cellClass: "font-semibold text-gray-900" },
                    { key: "origen_territorial", label: "Origen", sortable: false },
                    { key: "tipo_ruta", label: "Tipo", sortable: true },
                    { key: "nivel_dificultad", label: "Dificultad", sortable: true },
                    { key: "duracion_estimada", label: "Duración (min)", sortable: true, cellClass: "font-mono text-xs" },
                ],
            });
        } else if (tab === "paradas") {
            createDataTable(tableWrap, {
                endpoint: "/api/m2/paradas",
                defaultSort: "nombre_parada",
                searchPlaceholder: "Buscar parada, código terminal o modalidad...",
                columns: [
                    { key: "cod_terminal", label: "Terminal", sortable: true, cellClass: "font-mono font-semibold text-primary text-xs" },
                    { key: "nombre_parada", label: "Parada", sortable: true },
                    { key: "modalidad", label: "Modalidad", sortable: true },
                    { key: "nivel_accesibilidad", label: "Accesibilidad", sortable: true, cellClass: "text-center font-mono" },
                    { key: "estado_disponibilidad", label: "Disponibilidad", sortable: true },
                ],
            });
        } else if (tab === "tramos") {
            createDataTable(tableWrap, {
                endpoint: "/api/m2/tramos",
                defaultSort: "nombre_via",
                searchPlaceholder: "Buscar tramo vial...",
                columns: [
                    { key: "cod_via", label: "Cód. Vía", sortable: true, cellClass: "font-mono font-semibold text-primary text-xs" },
                    { key: "nombre_via", label: "Nombre de la Vía", sortable: true },
                    { key: "tipo_via", label: "Tipo", sortable: true },
                    { key: "estado_via", label: "Estado", sortable: true },
                    { key: "pendiente_pct", label: "Pendiente %", sortable: true, cellClass: "font-mono text-xs" },
                ],
            });
        } else if (tab === "accesible") {
            createDataTable(tableWrap, {
                endpoint: "/api/m2/consultas/movilidad-accesible",
                defaultSort: "nombre_ruta",
                searchPlaceholder: "Buscar ruta fija accesible universal...",
                columns: [
                    { key: "nombre_ruta", label: "Ruta Accesible", sortable: true, cellClass: "font-semibold text-emerald-800" },
                    { key: "nombre_estado", label: "Estado", sortable: true },
                    { key: "experto_curador", label: "Curador", sortable: true },
                    { key: "duracion_estimada", label: "Duración (min)", sortable: true, cellClass: "font-mono text-xs" },
                ],
            });
        } else {
            createDataTable(tableWrap, {
                endpoint: "/api/m2/reportes/conectividad-aforo",
                defaultSort: "capacidad_horaria_pax",
                defaultDir: "desc",
                searchPlaceholder: "Buscar parada en matriz de conectividad...",
                columns: [
                    { key: "nombre_parada", label: "Parada", sortable: true },
                    { key: "modalidad", label: "Modalidad", sortable: true },
                    { key: "capacidad_horaria_pax", label: "Capacidad (pax/h)", sortable: true, cellClass: "font-mono font-semibold text-primary" },
                    { key: "estado_operativo_efectivo", label: "Estado Efectivo", sortable: true },
                    { key: "total_rutas_servidas", label: "Rutas Servidas", sortable: true, cellClass: "text-center font-mono" },
                ],
            });
        }
    }

    container.querySelectorAll(".m2-tab").forEach((b) => {
        b.addEventListener("click", () => mountM2(b.dataset.m2tab));
    });
    const csvBtn = container.querySelector("#m2-rep-csv-btn");
    if (csvBtn) {
        csvBtn.addEventListener("click", async () => {
            try {
                await apiDownload("/api/m2/reportes/conectividad-aforo/csv", {}, "conectividad_aforo_m2.csv");
            } catch (err) {
                ctx.showToast(err.message, "error");
            }
        });
    }
    mountM2(activeTab);
}

function renderM3Portal(container) {
    container.className = "flex-1 overflow-hidden p-4 bg-gray-100";
    container.innerHTML = `
        <div class="h-full w-full flex flex-col space-y-2">
            <div class="flex items-center justify-between px-2 text-xs text-gray-500">
                <span>Portal de Módulo 3 (autenticación sincronizada con tu sesión actual).</span>
                <a href="/modulo-3/" target="_blank" class="text-primary hover:underline font-medium">
                    Abrir en pestaña independiente <i class="fa-solid fa-up-right-from-square ml-1"></i>
                </a>
            </div>
            <iframe src="/modulo-3/" title="Módulo 3 Rutas Venezuela" class="w-full flex-1 rounded-xl border border-gray-200 bg-white shadow-sm"></iframe>
        </div>
    `;
}

export function navigateTo(route) {
    if (!currentProfile) return;
    const validRoute = ROUTE_META[route] ? route : "m1-hitos";
    if (window.location.hash !== `#${validRoute}`) {
        window.location.hash = validRoute;
    }

    document.querySelectorAll(".nav-btn").forEach((btn) => {
        const active = btn.dataset.route === validRoute;
        btn.classList.toggle("bg-blue-800", active);
        btn.classList.toggle("border-l-4", active);
        btn.classList.toggle("border-accent", active);
        btn.classList.toggle("font-semibold", active);
    });

    const meta = ROUTE_META[validRoute];
    document.getElementById("header-title").textContent = meta.title;
    document.getElementById("header-subtitle").textContent = meta.subtitle;

    const main = document.getElementById("main-content");
    main.className = "flex-1 overflow-y-auto p-6 md:p-8 bg-gray-50";

    const ctx = {
        profile: currentProfile,
        showToast,
        openModal,
        closeModal,
        refreshHealth: checkHealth,
    };

    if (validRoute === "m2-explorar") {
        renderM2Explorer(main, ctx);
        return;
    }
    if (validRoute === "m3-portal") {
        renderM3Portal(main);
        return;
    }
    renderM1Route(validRoute, main, ctx);
}

function syncLoginFields() {
    const tipo = document.getElementById("login-tipo").value;
    const idLabel = document.getElementById("login-id-label");
    const docWrap = document.getElementById("login-doc-wrap");
    const licWrap = document.getElementById("login-lic-wrap");
    const licInput = document.getElementById("login-lic");

    idLabel.textContent =
        tipo === "Visitante"
            ? "Número de Documento"
            : tipo === "Guia"
              ? "Registro Turístico Nacional (RTN)"
              : "RIF";
    docWrap.classList.toggle("hidden", tipo !== "Visitante");
    licWrap.classList.toggle("hidden", tipo !== "Guia");
    licInput.required = tipo === "Guia";
}

function applySession(user) {
    currentProfile = user;
    document.getElementById("auth-screen").classList.add("hidden");
    document.getElementById("app-shell").classList.remove("hidden");

    const roleText = ROLE_LABELS[user.perfil] || user.perfil;
    document.getElementById("user-name").textContent = user.nombre;
    document.getElementById("user-role-badge").textContent = user.perfil;
    document.getElementById("header-role-pill").innerHTML = `
        <i class="fa-solid fa-user-shield mr-1.5"></i> ${escapeHtml(roleText)}
    `;

    document.querySelectorAll(".nav-btn[data-roles]").forEach((btn) => {
        const allowed = btn.dataset.roles.split(",");
        btn.classList.toggle("hidden", !allowed.includes(user.perfil));
    });

    checkHealth();
    const hashRoute = window.location.hash.replace("#", "");
    const defaultByRole = {
        Admin: "m1-hitos",
        Ente: "m1-hitos",
        Visitante: "m1-ra-visor",
        Guia: "m3-portal",
        Comercio: "m3-portal",
    };
    navigateTo(ROUTE_META[hashRoute] ? hashRoute : defaultByRole[user.perfil] || "m1-hitos");
}

function showAuthScreen(errorMsg = "") {
    currentProfile = null;
    clearToken();
    closeModal();
    document.getElementById("app-shell").classList.add("hidden");
    document.getElementById("auth-screen").classList.remove("hidden");
    const errEl = document.getElementById("login-error");
    if (errorMsg) {
        errEl.textContent = errorMsg;
        errEl.classList.remove("hidden");
    } else {
        errEl.classList.add("hidden");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("app-modal-close").addEventListener("click", closeModal);
    document.getElementById("app-modal").addEventListener("click", (e) => {
        if (e.target.id === "app-modal") closeModal();
    });

    document.querySelectorAll(".nav-btn[data-route]").forEach((btn) => {
        btn.addEventListener("click", () => navigateTo(btn.dataset.route));
    });

    window.addEventListener("hashchange", () => {
        const r = window.location.hash.replace("#", "");
        if (r && currentProfile) navigateTo(r);
    });

    window.addEventListener("rutas:unauthorized", () => {
        showAuthScreen("Tu sesión expiró o no es válida. Inicia sesión nuevamente.");
    });

    document.getElementById("login-tipo").addEventListener("change", syncLoginFields);
    syncLoginFields();

    document.querySelectorAll(".demo-login-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
            const preset = DEMO_USERS[btn.dataset.demo];
            if (!preset) return;
            document.getElementById("login-tipo").value = preset.tipo_actor;
            syncLoginFields();
            document.getElementById("login-id").value = preset.identificador;
            if (preset.tipo_actor === "Visitante") {
                document.getElementById("login-doc").value = preset.complemento;
            } else if (preset.tipo_actor === "Guia") {
                document.getElementById("login-lic").value = preset.complemento;
            }
            document.getElementById("login-pass").value = preset.contrasena;
        });
    });

    document.getElementById("logout-btn").addEventListener("click", () => {
        showAuthScreen();
        showToast("Sesión cerrada.", "info");
    });

    document.getElementById("login-form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById("login-submit");
        const errEl = document.getElementById("login-error");
        errEl.classList.add("hidden");
        submitBtn.disabled = true;

        const fd = new FormData(e.currentTarget);
        const tipo = fd.get("tipo_actor");
        try {
            const res = await apiPost("/api/auth/login", {
                tipo_actor: tipo,
                identificador: fd.get("identificador"),
                complemento: tipo === "Visitante" ? fd.get("documento") : tipo === "Guia" ? fd.get("licencia") : null,
                contrasena: fd.get("contrasena"),
            });
            setToken(res.access_token);
            document.getElementById("login-pass").value = "";
            applySession(res.usuario);
        } catch (err) {
            errEl.textContent = err.message;
            errEl.classList.remove("hidden");
        } finally {
            submitBtn.disabled = false;
        }
    });

    if (getToken()) {
        apiGet("/api/auth/me")
            .then((user) => applySession(user))
            .catch(() => showAuthScreen());
    } else {
        showAuthScreen();
    }
});
