/**
 * ============================================================================
 * Archivo: frontend/js/app.js
 * Módulo: Base común (Paso 0 - Contratos Congelados)
 * Descripción: Enrutador SPA sin dependencias, notificaciones Toast, gestor
 *              de modal reutilizable y verificación en vivo de /api/health.
 * ============================================================================
 */
import { apiGet, escapeHtml } from "./api.js";
import { renderM1Route } from "./modules/m1_patrimonio.js";
import { renderM2Route } from "./modules/m2_infraestructura.js";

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
    "m2-vias": {
        title: "Módulo 2 · Red de Tramos Viales y Catálogos (RF-CRUD-05)",
        subtitle: "Tramos viales con desnivel y pendiente dinámicos, condiciones de terreno y modos admitidos",
    },
    "m2-paradas": {
        title: "Módulo 2 · Paradas de Transporte (RF-CRUD-06)",
        subtitle: "Modalidad normalizada, equipamiento inclusivo, Adyacente_A, Cerca_De y Sirve_A",
    },
    "m2-rutas": {
        title: "Módulo 2 · Rutas Turísticas e Itinerarios (RF-CRUD-07)",
        subtitle: "Rutas fijas/dinámicas, secuenciación continua (RR-M2-02) y tiempo acumulado dinámico",
    },
    "m2-historiales": {
        title: "Módulo 2 · Historiales de Recorrido (RF-CRUD-08)",
        subtitle: "Seguimiento cronológico paso a paso (TG_VALIDAR_HISTORIAL_PASO) y duración real derivada",
    },
    "m2-ruteo-inclusivo": {
        title: "Módulo 2 · Motor de Ruteo Inclusivo (RF-VA-02)",
        subtitle: "Generación inteligente de rutas dinámicas accesibles (SP_GENERAR_RUTA_ACCESIBLE)",
    },
    "m2-reportes": {
        title: "Módulo 2 · Reporte Estratégico y Consultas Complejas",
        subtitle: "Matriz de Conectividad y Aforo de Transbordos + Transbordo 5 km + Movilidad Accesible",
    },
};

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
            <span>BD activa (${escapeHtml(res.database)} · ${res.hitos_registrados} hitos)</span>
        `;
    } catch (err) {
        badge.innerHTML = `
            <span class="w-2 h-2 rounded-full bg-red-400"></span>
            <span>Sin conexión a BD</span>
        `;
    }
}

export function navigateTo(route) {
    const validRoute = ROUTE_META[route] ? route : "m1-territorio";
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
    const routeCtx = {
        showToast,
        openModal,
        closeModal,
        refreshHealth: checkHealth,
    };
    if (validRoute.startsWith("m2-")) {
        renderM2Route(validRoute, main, routeCtx);
    } else {
        renderM1Route(validRoute, main, routeCtx);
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
        if (r) navigateTo(r);
    });

    checkHealth();
    const initial = window.location.hash.replace("#", "") || "m1-hitos";
    navigateTo(initial);
});
