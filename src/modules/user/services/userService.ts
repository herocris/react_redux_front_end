import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readTableOptions } from '../../../api/pagination';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import { readCatalog, type ListParams } from '../../../api/catalog';
import type { User, UserEntity, UserResponse, UserListResponse } from '../types';
const toEntity = ({ identificador: id, ...rest }: UserResponse): UserEntity => ({ ...rest, id: readId(id), roles: rest.roles?.map(readId), permisos: rest.permisos?.map(readId) });
export const userService = {
    async list({ page, sortBy, orderType, per_page, search_by, valueSearch }: ListParams, signal?: AbortSignal) {
        const sort = sortBy === 'id' ? 'identificador' : sortBy;
        const { data: response } = await api.get<UserListResponse>(
            `/user?page=${page}&sort_by=${sort}&type=${orderType}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: response.data.map(toEntity), tableOptions: readTableOptions(response) };
    },
    catalog(signal?: AbortSignal): Promise<UserEntity[]> { return readCatalog(userService.list, signal); },
    async create(values: User, signal?: AbortSignal): Promise<UserEntity> {
        const { nombre, correo, password, roles, permisos } = values;
        const { data } = await api.post<ResourceResponse<UserResponse>>('/user', { nombre, correo, password, roles, permisos }, { signal });
        return toEntity(readResource(data));
    },
    async update(values: User & { id: number }, signal?: AbortSignal): Promise<UserEntity | undefined> {
        const { nombre, correo, password, roles, permisos } = values;
        const response = await api.put<UpdateResponse<UserResponse>>(`/user/${readId(values.id)}`, { nombre, correo, password, roles, permisos }, { signal });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> { await api.delete(`/user/${readId(id)}`, { signal }); },
};
