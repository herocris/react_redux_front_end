import dayjs from 'dayjs';
import { confiscationService, type ConfiscationEntity } from './confiscationService';

export interface OverviewPeriod { start_date: string; end_date: string }
export interface MonthlyConfiscations { month: string; label: string; count: number }
export interface MunicipalityCount { municipality: string; department: string; count: number }
export interface ConfiscationOverview {
    total: number;
    monthly: MonthlyConfiscations[];
    municipalities: MunicipalityCount[];
    recent: ConfiscationEntity[];
}

export const overviewPeriod = (month: string, today = dayjs().format('YYYY-MM-DD')): OverviewPeriod => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > today.slice(0, 7)) throw new Error('Elige un mes válido que no sea futuro.');
    const end = dayjs(`${month}-01`);
    return { start_date: end.subtract(11, 'month').format('YYYY-MM-DD'),
        end_date: month === today.slice(0, 7) ? today : end.endOf('month').format('YYYY-MM-DD') };
};

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && dayjs(value).format('YYYY-MM-DD') === value;
class OverviewReadError extends Error {
    readonly error: string;
    constructor(message: string) { super(message); this.error = message; }
}

// The current API has no count-by-month/ranking endpoint. Walk only the needed
// date-sorted pages, with a hard request budget. Never expose a partial aggregate.
export const getConfiscationOverview = async (period: OverviewPeriod, signal?: AbortSignal): Promise<ConfiscationOverview> => {
    if (!validDate(period.start_date) || !validDate(period.end_date) || period.start_date > period.end_date) throw new Error('Período inválido.');
    const monthly: MonthlyConfiscations[] = [];
    for (let month = dayjs(period.start_date).startOf('month'); month.format('YYYY-MM') <= period.end_date.slice(0, 7); month = month.add(1, 'month')) {
        monthly.push({ month: month.format('YYYY-MM'), label: month.format('MM/YYYY'), count: 0 });
    }
    const municipalities = new Map<string, MunicipalityCount>();
    const recent: ConfiscationEntity[] = [];
    const ids = new Set<number>();
    let previousDate = '9999-12-31', expectedTotal: number | undefined, expectedPages: number | undefined, total = 0;
    for (let page = 1; page <= 20; page++) {
        signal?.throwIfAborted();
        const { rows, tableOptions: meta } = await confiscationService.list({ page, per_page: 100,
            sortBy: 'fecha', orderType: 'desc', search_by: '', valueSearch: '' }, signal);
        signal?.throwIfAborted();
        if (!Number.isSafeInteger(meta.total) || meta.total < 0 || meta.current_page !== page ||
            !Number.isSafeInteger(meta.last_page) || meta.last_page < page ||
            (expectedTotal !== undefined && (meta.total !== expectedTotal || meta.last_page !== expectedPages)) ||
            (rows.length === 0 && meta.total > 0)) throw new OverviewReadError('El listado cambió o está incompleto. Vuelve a actualizar el resumen.');
        expectedTotal = meta.total; expectedPages = meta.last_page;
        let reachedStart = false;
        for (const row of rows) {
            if (ids.has(row.id) || !validDate(row.fecha) || row.fecha > previousDate) throw new OverviewReadError('No se pudo verificar el orden y la integridad del resumen.');
            ids.add(row.id); previousDate = row.fecha;
            if (row.fecha < period.start_date) { reachedStart = true; continue; }
            if (row.fecha > period.end_date) continue;
            total++;
            const bucket = monthly.find(item => item.month === row.fecha.slice(0, 7));
            if (bucket) bucket.count++;
            const key = JSON.stringify([row.departamento, row.municipalidad]);
            const entry = municipalities.get(key) ?? { municipality: row.municipalidad || 'Sin municipio', department: row.departamento || 'Sin departamento', count: 0 };
            entry.count++; municipalities.set(key, entry);
            if (recent.length < 5) recent.push(row);
        }
        if (reachedStart || page === meta.last_page) {
            if (page === meta.last_page && ids.size !== meta.total) throw new OverviewReadError('El listado está incompleto. Vuelve a actualizar el resumen.');
            return { total, monthly, recent, municipalities: [...municipalities.values()]
                .sort((a, b) => b.count - a.count || a.municipality.localeCompare(b.municipality, 'es') || a.department.localeCompare(b.department, 'es')).slice(0, 5) };
        }
    }
    throw new OverviewReadError('Este período supera el límite del resumen. Puedes consultar los registros en Decomisos.');
};
