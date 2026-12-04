import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import type { ListParams } from '../../../api/catalog';
import { readSublistPagination, type SublistResponse } from '../../../api/sublistPagination';
import type { WeaponConfiscation } from '../types';

type Relation = { identificador: number; descripcion: string };
type Response = Omit<WeaponConfiscation, 'identificador' | 'decomiso' | 'arma'> & {
    identificador: number;
    decomiso: { identificador: number };
    arma: Relation;
};
const toEntity = ({ decomiso, arma, ...rest }: Response): WeaponConfiscation => ({
    decomiso: readId(decomiso.identificador), arma: readId(arma.identificador), arma_nombre: arma.descripcion,

    ...rest, identificador: readId(rest.identificador),
});
export const weaponConfiscationService = {
    async list(parent: number, params: ListParams, signal?: AbortSignal) {
        const { page, per_page, search_by, valueSearch } = params;
        const { data } = await api.get<SublistResponse<Response>>(
            `/weaponConfiscation/${readId(parent)}/confiscation?page=${page}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: data.data.map(toEntity), tableOptions: readSublistPagination(data, params) };
    },
    async create(values: WeaponConfiscation, signal?: AbortSignal) {
        const { cantidad, foto, decomiso, arma } = values;
        const { data } = await api.post<ResourceResponse<Response>>('/weaponConfiscation', { cantidad, foto, decomiso, arma },
            { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return toEntity(readResource(data));
    },
    async update(values: WeaponConfiscation & { identificador: number }, signal?: AbortSignal) {
        const payload = new FormData();
        payload.append('cantidad', values.cantidad.toString());

        payload.append('decomiso', values.decomiso.toString());
        payload.append('arma', values.arma.toString());

        if (values.foto instanceof File) payload.append('foto', values.foto);
        payload.append('_method', 'PUT');
        const response = await api.post<UpdateResponse<Response>>(`/weaponConfiscation/${readId(values.identificador)}`, payload,
            { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> {
        await api.delete(`/weaponConfiscation/${readId(id)}`, { signal });
    },
};
