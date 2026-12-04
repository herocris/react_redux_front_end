import { readTableOptions } from '../../../api/pagination';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import dayjs from 'dayjs';
import type { ListParams } from '../../../api/catalog';
import type { ActivityListResponse } from '../types';
export const activityService = {
    async list({ page, sortBy, orderType, per_page, search_by, valueSearch }: ListParams, signal?: AbortSignal) {
        const sort = sortBy === 'id' ? 'identificador' : sortBy;
        const { data: response } = await api.get<ActivityListResponse>(
            `/activity?page=${page}&sort_by=${sort}&type=${orderType}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: response.data.map(({ identificador: id, cambios, fecha, ...rest }) => ({
            id: readId(id), cambios: JSON.stringify(cambios), fecha: dayjs(fecha).format('DD-MM-YYYY HH:mm:ss'), ...rest, id_usuario: rest.id_usuario === null ? null : readId(rest.id_usuario),
        })), tableOptions: readTableOptions(response) };
    },
};
