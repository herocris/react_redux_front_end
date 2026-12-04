import type { PaginatedResponse } from "../../api/pagination";
import type { ApiErrorMessage } from '../../api/apiErrors';

export interface Drug {
    id?: number,
    identificador?: number,
    descripcion: string,
    logo: string | File
}


export interface DrugFormModalProps {
    handleOpen: (open: boolean) => void;
    loading: boolean
    activeDrug: Drug
    onSaveOrUptdate: (values: Drug) => Promise<void>
    errorMessage: ApiErrorMessage
}
export type DrugResponse = Omit<Drug, 'id' | 'identificador' | 'logo'> & {
    identificador: number;
    logo: string;
};

export type DrugListResponse = PaginatedResponse<DrugResponse>;

export type DrugEntity = Omit<DrugResponse, 'identificador'> & { id: number };
