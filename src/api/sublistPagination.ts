import type { PaginatedResponse } from './pagination';
import type { TableOptions } from '../shared/interfaces/sharedInterfaces';
import type { ListParams } from './catalog';

export type SublistResponse<T> = PaginatedResponse<T> | (Partial<TableOptions> & { data: T[] });

// P06: Laravel omits pagination when the parent has no children. Only an
// empty first page proves zero; a later empty page cannot establish a total.
export const readSublistPagination = <T>(response: SublistResponse<T>, params: ListParams): TableOptions => {
    const metadata = 'meta' in response ? response.meta : response;
    const fields = [metadata.total, metadata.current_page, metadata.last_page, metadata.per_page];
    if (response.data.length === 0 && !('meta' in response) && params.page === 1 && fields.every(value => value === undefined)) {
        return { total: 0, current_page: 1, last_page: 1, per_page: params.per_page };
    }
    const { total, current_page, last_page, per_page } = metadata;
    if (typeof total !== 'number' || !Number.isSafeInteger(total) || total < 0 ||
        current_page !== params.page || typeof last_page !== 'number' || !Number.isSafeInteger(last_page) || last_page < 1 ||
        typeof per_page !== 'number' || !Number.isSafeInteger(per_page) || per_page < 1) {
        throw { error: 'No se pudo verificar la paginación de subdecomisos. Reintenta el listado.' };
    }
    return { total, current_page, last_page, per_page };
};
