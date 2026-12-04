import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readTableOptions, type PaginatedResponse } from '../../../api/pagination';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import type { ListParams } from '../../../api/catalog';
import type { Confiscation } from '../types';

export type ConfiscationEntity = Confiscation & { id: number };
type Response = Omit<Confiscation, 'id' | 'identificador'> & { identificador: number };
const toEntity = ({ identificador: id, ...rest }: Response): ConfiscationEntity => ({ ...rest, id: readId(id) });
export const confiscationService = {
    async list({ page, sortBy, orderType, per_page, search_by, valueSearch }: ListParams, signal?: AbortSignal) {
        const sort = sortBy === 'id' ? 'identificador' : sortBy;
        const { data: response } = await api.get<PaginatedResponse<Response>>(
            `/confiscation?page=${page}&sort_by=${sort}&type=${orderType}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: response.data.map(toEntity), tableOptions: readTableOptions(response) };
    },
    async detail(id: number, signal?: AbortSignal) {
        const { data } = await api.get<ResourceResponse<Response>>(`/confiscation/${readId(id)}`, { signal });
        return toEntity(readResource(data));
    },
    async create(values: Confiscation, signal?: AbortSignal) {
        const { fecha, observacion, direccion, departamento, municipalidad, latitud, longitud } = values;
        const { data } = await api.post<ResourceResponse<Response>>('/confiscation', { fecha, observacion, direccion, departamento, municipalidad, latitud, longitud }, { signal });
        return toEntity(readResource(data));
    },
    async update(values: Confiscation & { id: number }, signal?: AbortSignal) {
        const { fecha, observacion, direccion, departamento, municipalidad, latitud, longitud } = values;
        const response = await api.put<UpdateResponse<Response>>(`/confiscation/${readId(values.id)}`, { fecha, observacion, direccion, departamento, municipalidad, latitud, longitud }, { signal });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> {
        await api.delete(`/confiscation/${readId(id)}`, { signal });
    },
};
