/**
 * ============================================================================
 * Archivo: frontend/js/api.js
 * Módulo: Base común (Paso 0 + Autenticación unificada por roles)
 * Descripción: Cliente HTTP fetch reutilizable para consumir la API FastAPI,
 *              gestionar token Bearer compartido con M3 y propagar mensajes
 *              reales de restricciones e integridad devueltos por PostgreSQL.
 * ============================================================================
 */

export const SESSION_KEY = "rutas-m3-session";

export function getToken() {
    return sessionStorage.getItem(SESSION_KEY);
}

export function setToken(token) {
    if (token) {
        sessionStorage.setItem(SESSION_KEY, token);
    }
}

export function clearToken() {
    sessionStorage.removeItem(SESSION_KEY);
}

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
    const token = getToken();
    const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(options.headers || {}),
    };

    const resp = await fetch(url, { ...options, headers });
    const contentType = resp.headers.get("content-type") || "";
    const isJson = contentType.includes("application/json");
    const body = isJson ? await resp.json() : await resp.text();

    if (!resp.ok) {
        if (resp.status === 401 && !url.startsWith("/api/auth/login")) {
            window.dispatchEvent(new CustomEvent("rutas:unauthorized"));
        }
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

export async function apiDownload(path, params = {}, filename = "reporte.csv") {
    const token = getToken();
    const resp = await fetch(`${path}${buildQuery(params)}`, {
        method: "GET",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!resp.ok) {
        let msg = `Error HTTP ${resp.status}`;
        try {
            const errJson = await resp.json();
            if (errJson?.detail) msg = errJson.detail;
        } catch {
            // ignorar
        }
        if (resp.status === 401) {
            window.dispatchEvent(new CustomEvent("rutas:unauthorized"));
        }
        throw new Error(msg);
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
