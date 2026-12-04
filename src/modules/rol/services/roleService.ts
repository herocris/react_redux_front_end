import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readTableOptions } from '../../../api/pagination';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import { readCatalog, type ListParams } from '../../../api/catalog';
import type { Role, RoleEntity, RoleResponse, RoleListResponse } from '../types';
const toEntity = ({ identificador: id, ...rest }: RoleResponse): RoleEntity => ({ ...rest, id: readId(id), permisos: rest.permisos?.map(readId) });
export const roleService = {
    async list({ page, sortBy, orderType, per_page, search_by, valueSearch }: ListParams, signal?: AbortSignal) {
        const sort = sortBy === 'id' ? 'identificador' : sortBy;
        const { data: response } = await api.get<RoleListResponse>(
            `/role?page=${page}&sort_by=${sort}&type=${orderType}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: response.data.map(toEntity), tableOptions: readTableOptions(response) };
    },
    catalog(signal?: AbortSignal): Promise<RoleEntity[]> { return readCatalog(roleService.list, signal); },
    async create(values: Role, signal?: AbortSignal): Promise<RoleEntity> {
        const { nombre, permisos } = values;
        const { data } = await api.post<ResourceResponse<RoleResponse>>('/role', { nombre, permisos }, { signal });
        return toEntity(readResource(data));
    },
    async update(values: Role & { id: number }, signal?: AbortSignal): Promise<RoleEntity | undefined> {
        const { nombre, permisos } = values;
        const response = await api.put<UpdateResponse<RoleResponse>>(`/role/${readId(values.id)}`, { nombre, permisos }, { signal });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> { await api.delete(`/role/${readId(id)}`, { signal }); },
};
