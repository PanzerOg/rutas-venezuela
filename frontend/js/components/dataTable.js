/**
 * ============================================================================
 * Archivo: frontend/js/components/dataTable.js
 * Módulo: Base común (Paso 0 - Contratos Congelados)
 * Descripción: Componente DataTable reutilizable con búsqueda multicriterio,
 *              ordenamiento dinámico por columnas y paginación server-side.
 * ============================================================================
 */
import { apiGet, escapeHtml } from "../api.js";

export function createDataTable(container, config) {
    const state = {
        page: 1,
        pageSize: config.pageSize || 10,
        sortBy: config.defaultSort || null,
        sortDir: config.defaultDir || "asc",
        q: "",
        filters: { ...(config.initialFilters || {}) },
        lastData: null,
        items: [],
    };

    container.innerHTML = `
        <div class="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div class="p-4 border-b border-gray-200 bg-gray-50/70 space-y-3 no-print">
                <div class="flex flex-wrap items-center gap-3">
                    <div class="relative flex-1 min-w-[220px]">
                        <i class="fa-solid fa-magnifying-glass text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 text-sm"></i>
                        <input data-role="search" type="text" value="${escapeHtml(state.q)}"
                            placeholder="${escapeHtml(config.searchPlaceholder || "Buscar registros...")}"
                            class="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary">
                    </div>
                    <div data-role="filters-wrap" class="flex flex-wrap items-center gap-2"></div>
                    <button data-role="reset-btn" type="button"
                        class="px-3 py-2 text-xs font-medium text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-100">
                        <i class="fa-solid fa-rotate-left mr-1"></i> Limpiar
                    </button>
                </div>
                <div data-role="quick-bar" class="hidden flex-wrap items-center gap-2"></div>
            </div>

            <div class="overflow-x-auto">
                <table class="w-full text-sm text-left">
                    <thead data-role="thead" class="bg-gray-100 text-gray-700 text-xs uppercase tracking-wider border-b border-gray-200"></thead>
                    <tbody data-role="tbody" class="divide-y divide-gray-200 bg-white"></tbody>
                </table>
            </div>

            <div class="px-4 py-3 border-t border-gray-200 bg-gray-50/70 flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600 no-print">
                <div class="flex items-center space-x-2">
                    <span data-role="summary">Cargando...</span>
                    <select data-role="page-size" class="border border-gray-300 rounded px-2 py-1 bg-white text-xs">
                        ${[5, 10, 20, 50]
                            .map((n) => `<option value="${n}" ${n === state.pageSize ? "selected" : ""}>${n} / pág.</option>`)
                            .join("")}
                    </select>
                </div>
                <div class="flex items-center space-x-2">
                    <button data-role="prev-btn" type="button"
                        class="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium">
                        <i class="fa-solid fa-chevron-left mr-1"></i> Anterior
                    </button>
                    <span data-role="page-indicator" class="font-semibold text-gray-700 px-2">Página 1 de 1</span>
                    <button data-role="next-btn" type="button"
                        class="px-3 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-100 disabled:opacity-40 disabled:cursor-not-allowed font-medium">
                        Siguiente <i class="fa-solid fa-chevron-right ml-1"></i>
                    </button>
                </div>
            </div>
        </div>
    `;

    const searchInput = container.querySelector('[data-role="search"]');
    const filtersWrap = container.querySelector('[data-role="filters-wrap"]');
    const quickBar = container.querySelector('[data-role="quick-bar"]');
    const resetBtn = container.querySelector('[data-role="reset-btn"]');
    const thead = container.querySelector('[data-role="thead"]');
    const tbody = container.querySelector('[data-role="tbody"]');
    const summaryEl = container.querySelector('[data-role="summary"]');
    const pageSizeSelect = container.querySelector('[data-role="page-size"]');
    const prevBtn = container.querySelector('[data-role="prev-btn"]');
    const nextBtn = container.querySelector('[data-role="next-btn"]');
    const pageIndicator = container.querySelector('[data-role="page-indicator"]');

    const filterDefs = config.filters || [];
    const filterEls = {};

    filterDefs.forEach((f) => {
        const sel = document.createElement("select");
        sel.className = "text-sm border border-gray-300 rounded-lg px-2.5 py-2 bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-primary/30";
        sel.dataset.filterKey = f.key;
        const optAll = document.createElement("option");
        optAll.value = "";
        optAll.textContent = f.placeholder || `Todos (${f.label})`;
        sel.appendChild(optAll);

        (f.options || []).forEach((opt) => {
            const o = document.createElement("option");
            o.value = opt.value;
            o.textContent = opt.label;
            if (String(state.filters[f.key] ?? "") === String(opt.value)) {
                o.selected = true;
            }
            sel.appendChild(o);
        });

        sel.addEventListener("change", () => {
            state.filters[f.key] = sel.value;
            state.page = 1;
            if (typeof f.onChange === "function") {
                f.onChange(sel.value, filterEls, state);
            }
            load();
        });

        filterEls[f.key] = sel;
        filtersWrap.appendChild(sel);
    });

    if (Array.isArray(config.quickButtons) && config.quickButtons.length > 0) {
        quickBar.classList.remove("hidden");
        quickBar.classList.add("flex");
        config.quickButtons.forEach((qb) => {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "px-2.5 py-1 text-xs rounded-full bg-blue-50 text-primary border border-blue-200 hover:bg-blue-100 font-medium";
            btn.textContent = qb.label;
            btn.addEventListener("click", () => {
                if (typeof qb.q === "string") {
                    state.q = qb.q;
                    searchInput.value = qb.q;
                }
                if (qb.filters) {
                    Object.assign(state.filters, qb.filters);
                    Object.entries(filterEls).forEach(([k, sel]) => {
                        sel.value = state.filters[k] ?? "";
                    });
                }
                state.page = 1;
                load();
            });
            quickBar.appendChild(btn);
        });
    }

    function renderHeader() {
        const ths = config.columns
            .map((col) => {
                if (!col.sortable) {
                    return `<th class="px-4 py-3 font-semibold">${escapeHtml(col.label)}</th>`;
                }
                const active = state.sortBy === col.key;
                const icon = active
                    ? state.sortDir === "asc"
                        ? '<i class="fa-solid fa-sort-up ml-1 text-primary"></i>'
                        : '<i class="fa-solid fa-sort-down ml-1 text-primary"></i>'
                    : '<i class="fa-solid fa-sort ml-1 text-gray-400"></i>';
                return `
                    <th data-sort-key="${escapeHtml(col.key)}"
                        class="px-4 py-3 font-semibold cursor-pointer hover:bg-gray-200/70 select-none whitespace-nowrap">
                        <span>${escapeHtml(col.label)}</span>${icon}
                    </th>
                `;
            })
            .join("");

        const actionTh = config.actions && config.actions.length > 0
            ? `<th class="px-4 py-3 font-semibold text-right no-print">Acciones</th>`
            : "";

        thead.innerHTML = `<tr>${ths}${actionTh}</tr>`;

        thead.querySelectorAll("th[data-sort-key]").forEach((th) => {
            th.addEventListener("click", () => {
                const key = th.dataset.sortKey;
                if (state.sortBy === key) {
                    state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
                } else {
                    state.sortBy = key;
                    state.sortDir = "asc";
                }
                state.page = 1;
                load();
            });
        });
    }

    function renderBody(items) {
        const colSpan = config.columns.length + (config.actions && config.actions.length > 0 ? 1 : 0);
        if (!items || items.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="${colSpan}" class="px-4 py-10 text-center text-gray-500">
                        <i class="fa-regular fa-folder-open text-2xl mb-2 block text-gray-300"></i>
                        No se encontraron registros con los criterios actuales.
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = items
            .map((row, idx) => {
                const tds = config.columns
                    .map((col) => {
                        const val = typeof col.render === "function" ? col.render(row) : escapeHtml(row[col.key] ?? "");
                        return `<td class="px-4 py-3 align-middle ${col.cellClass || ""}">${val}</td>`;
                    })
                    .join("");

                let actionTd = "";
                if (config.actions && config.actions.length > 0) {
                    const btns = config.actions
                        .map((act, aIdx) => {
                            if (typeof act.visible === "function" && !act.visible(row)) return "";
                            return `
                                <button type="button" data-row-idx="${idx}" data-act-idx="${aIdx}"
                                    title="${escapeHtml(act.label)}"
                                    class="${act.className || "px-2 py-1 text-xs rounded border border-gray-300 hover:bg-gray-100"}">
                                    ${act.icon ? `<i class="${escapeHtml(act.icon)}"></i>` : escapeHtml(act.label)}
                                </button>
                            `;
                        })
                        .join(" ");
                    actionTd = `<td class="px-4 py-3 text-right whitespace-nowrap space-x-1 no-print">${btns}</td>`;
                }
                return `<tr class="hover:bg-blue-50/40 transition-colors">${tds}${actionTd}</tr>`;
            })
            .join("");

        tbody.querySelectorAll("button[data-row-idx]").forEach((btn) => {
            btn.addEventListener("click", () => {
                const r = state.items[Number(btn.dataset.rowIdx)];
                const a = config.actions[Number(btn.dataset.actIdx)];
                if (r && a && typeof a.onClick === "function") {
                    a.onClick(r);
                }
            });
        });
    }

    async function load() {
        renderHeader();
        const colSpan = config.columns.length + (config.actions && config.actions.length > 0 ? 1 : 0);
        tbody.innerHTML = `
            <tr>
                <td colspan="${colSpan}" class="px-4 py-8 text-center text-gray-400">
                    <i class="fa-solid fa-spinner fa-spin mr-2"></i> Consultando PostgreSQL...
                </td>
            </tr>
        `;
        try {
            const params = {
                page: state.page,
                page_size: state.pageSize,
                sort_by: state.sortBy,
                sort_dir: state.sortDir,
                q: state.q,
                ...state.filters,
            };
            const data = await apiGet(config.endpoint, params);
            state.lastData = data;
            state.items = data.items || [];
            state.page = data.page || 1;
            state.sortBy = data.sort_by || state.sortBy;
            state.sortDir = data.sort_dir || state.sortDir;

            renderHeader();
            renderBody(state.items);

            const total = data.total ?? state.items.length;
            const totalPages = data.total_pages ?? 1;
            summaryEl.textContent = `Total: ${total} registro(s)`;
            pageIndicator.textContent = `Página ${state.page} de ${totalPages}`;
            prevBtn.disabled = state.page <= 1;
            nextBtn.disabled = state.page >= totalPages;

            if (typeof config.onData === "function") {
                config.onData(data);
            }
        } catch (err) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="${colSpan}" class="px-4 py-6 text-center text-red-600">
                        <i class="fa-solid fa-circle-exclamation mr-2"></i> ${escapeHtml(err.message)}
                    </td>
                </tr>
            `;
            if (typeof config.onError === "function") {
                config.onError(err);
            }
        }
    }

    let searchTimer = null;
    searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
            state.q = searchInput.value;
            state.page = 1;
            load();
        }, 260);
    });

    resetBtn.addEventListener("click", () => {
        state.q = "";
        searchInput.value = "";
        state.filters = { ...(config.initialFilters || {}) };
        Object.entries(filterEls).forEach(([k, sel]) => {
            sel.value = state.filters[k] ?? "";
        });
        state.page = 1;
        state.sortBy = config.defaultSort || null;
        state.sortDir = config.defaultDir || "asc";
        load();
    });

    pageSizeSelect.addEventListener("change", () => {
        state.pageSize = Number(pageSizeSelect.value);
        state.page = 1;
        load();
    });

    prevBtn.addEventListener("click", () => {
        if (state.page > 1) {
            state.page -= 1;
            load();
        }
    });

    nextBtn.addEventListener("click", () => {
        const totalPages = state.lastData?.total_pages || 1;
        if (state.page < totalPages) {
            state.page += 1;
            load();
        }
    });

    load();

    return {
        reload: load,
        getParams: () => ({ q: state.q, ...state.filters }),
        setFilters: (nextFilters) => {
            Object.assign(state.filters, nextFilters);
            Object.entries(filterEls).forEach(([k, sel]) => {
                sel.value = state.filters[k] ?? "";
            });
            state.page = 1;
            load();
        },
        getFilterElement: (key) => filterEls[key],
    };
}
