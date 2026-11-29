/**
 * ============================================================================
 * Archivo: frontend/js/api.js
 * Módulo: Base común (Paso 0 - Contratos Congelados)
 * Descripción: Cliente HTTP fetch reutilizable para consumir la API FastAPI,
 *              normalizar parámetros de paginado/búsqueda y propagar mensajes
 *              reales de restricciones e integridad devueltos por PostgreSQL.
 * ============================================================================
 */

export function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

export function buildQuery(params = {}) {
    const usp = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
        if (val !== null && val !== undefined && String(val).trim() !== "") {
            usp.set(key, String(val));
        }
    });
    const qs = usp.toString();
    return qs ? `?${qs}` : "";
}

async function request(url, options = {}) {
    const config = {
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {}),
        },
        ...options,
    };

    const resp = await fetch(url, config);
    const contentType = resp.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await resp.json() : await resp.text();

    if (!resp.ok) {
        let msg = `Error HTTP ${resp.status}`;
        if (isJson && body) {
            if (typeof body.detail === "string") {
                msg = body.detail;
            } else if (Array.isArray(body.detail)) {
                msg = body.detail
                    .map((d) => `${(d.loc || []).slice(-1)[0] || "campo"}: ${d.msg}`)
                    .join(" | ");
            }
        } else if (typeof body === "string" && body.trim()) {
            msg = body;
        }
        const err = new Error(msg);
        err.status = resp.status;
        err.payload = body;
        throw err;
    }

    return body;
}

export function apiGet(path, params = {}) {
    return request(`${path}${buildQuery(params)}`, { method: "GET" });
}

export function apiPost(path, data = {}, params = {}) {
    return request(`${path}${buildQuery(params)}`, {
        method: "POST",
        body: JSON.stringify(data),
    });
}

export function apiPut(path, data = {}, params = {}) {
    return request(`${path}${buildQuery(params)}`, {
        method: "PUT",
        body: JSON.stringify(data),
    });
}

export function apiDelete(path, params = {}) {
    return request(`${path}${buildQuery(params)}`, { method: "DELETE" });
}
