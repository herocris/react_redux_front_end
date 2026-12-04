import { readResource, readUpdatedResource, type ResourceResponse, type UpdateResponse } from '../../../api/resourceResponse';
import { readId } from '../../../api/identifiers';
import api from '../../../api/graphdataApi';
import type { ListParams } from '../../../api/catalog';
import { readSublistPagination, type SublistResponse } from '../../../api/sublistPagination';
import type { AmmunitionConfiscation } from '../types';

type Relation = { identificador: number; descripcion: string };
type Response = Omit<AmmunitionConfiscation, 'identificador' | 'decomiso' | 'municion'> & {
    identificador: number;
    decomiso: { identificador: number };
    municion: Relation;
};
const toEntity = ({ decomiso, municion, ...rest }: Response): AmmunitionConfiscation => ({
    decomiso: readId(decomiso.identificador), municion: readId(municion.identificador), municion_nombre: municion.descripcion,

    ...rest, identificador: readId(rest.identificador),
});
export const ammunitionConfiscationService = {
    async list(parent: number, params: ListParams, signal?: AbortSignal) {
        const { page, per_page, search_by, valueSearch } = params;
        const { data } = await api.get<SublistResponse<Response>>(
            `/ammunitionConfiscation/${readId(parent)}/confiscation?page=${page}&per_page=${per_page}&${search_by}=${valueSearch}`, { signal });
        return { rows: data.data.map(toEntity), tableOptions: readSublistPagination(data, params) };
    },
    async create(values: AmmunitionConfiscation, signal?: AbortSignal) {
        const { cantidad, foto, decomiso, municion } = values;
        const { data } = await api.post<ResourceResponse<Response>>('/ammunitionConfiscation', { cantidad, foto, decomiso, municion },
            { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return toEntity(readResource(data));
    },
    async update(values: AmmunitionConfiscation & { identificador: number }, signal?: AbortSignal) {
        const payload = new FormData();
        payload.append('cantidad', values.cantidad.toString());

        payload.append('decomiso', values.decomiso.toString());
        payload.append('municion', values.municion.toString());

        if (values.foto instanceof File) payload.append('foto', values.foto);
        payload.append('_method', 'PUT');
        const response = await api.post<UpdateResponse<Response>>(`/ammunitionConfiscation/${readId(values.identificador)}`, payload,
            { signal, headers: { 'Content-Type': 'multipart/form-data' } });
        return readUpdatedResource(response, toEntity);
    },
    async remove(id: number, signal?: AbortSignal): Promise<void> {
        await api.delete(`/ammunitionConfiscation/${readId(id)}`, { signal });
    },
};
