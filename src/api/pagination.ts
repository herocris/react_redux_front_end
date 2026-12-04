import type { TableOptions } from '../shared/interfaces/sharedInterfaces';

type PaginationLink = { url: string | null; label: string; active: boolean; page?: number | null };

export type PaginatedResponse<T> = { data: T[] } & (TableOptions | {
    success: boolean;
    message: string;
    links: { first: string; last: string; prev: string | null; next: string | null };
    meta: TableOptions & { from: number | null; to: number | null; path: string; links: PaginationLink[] };
});

export const readTableOptions = <T>(response: PaginatedResponse<T>): TableOptions => {
    if ('meta' in response) {
        const { total, current_page, last_page, per_page } = response.meta;
        return { total, current_page, last_page, per_page };
    }
    const metadata: TableOptions & { data?: T[] } = { ...response };
    delete metadata.data;
    return metadata;
};
