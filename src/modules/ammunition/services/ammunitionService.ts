import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readTableOptions } from '../../../api/pagination';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import { readCatalog, type ListParams } from '../../../api/catalog';
import type { Ammunition, AmmunitionEntity, AmmunitionResponse, AmmunitionListResponse } from '../types';
const toEntity = ({ identificador: id, ...rest }: AmmunitionResponse): AmmunitionEntity => ({ ...rest, id: readId(id) });
export const ammunitionService = {
    async list({ page, sortBy, orderType, per_page, search_by, valueSearch }: ListParams, signal?: AbortSignal) {
        const sort = sortBy === 'id' ? 'identificador' : sortBy;
        const { data: response } = await api.get<AmmunitionListResponse>(
            `/ammunition?page=${page}&sort_by=${sort}&type=${orderType}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: response.data.map(toEntity), tableOptions: readTableOptions(response) };
    },
    catalog(signal?: AbortSignal): Promise<AmmunitionEntity[]> { return readCatalog(ammunitionService.list, signal); },
    async create(values: Ammunition, signal?: AbortSignal): Promise<AmmunitionEntity> {
        const { descripcion, logo } = values;
        const { data } = await api.post<ResourceResponse<AmmunitionResponse>>('/ammunition', { descripcion, logo }, { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return toEntity(readResource(data));
    },
    async update(values: Ammunition & { id: number }, signal?: AbortSignal): Promise<AmmunitionEntity | undefined> {
        const payload = new FormData();
        payload.append('descripcion', values.descripcion);
        if (values.logo instanceof File) payload.append('logo', values.logo);
        payload.append('_method', 'PUT');
        const response = await api.post<UpdateResponse<AmmunitionResponse>>(`/ammunition/${readId(values.id)}`, payload, { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> { await api.delete(`/ammunition/${readId(id)}`, { signal }); },
};
