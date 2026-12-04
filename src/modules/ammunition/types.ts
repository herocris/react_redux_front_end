import type { PaginatedResponse } from "../../api/pagination";
import type { ApiErrorMessage } from '../../api/apiErrors';

export interface Ammunition {
    id?: number,
    identificador?: number,
    descripcion: string,
    logo: string | File
}


export interface AmmunitionFormModalProps {
    handleOpen: (open: boolean) => void;
    loading: boolean
    activeAmmunition: Ammunition
    onSaveOrUptdate: (values: Ammunition) => Promise<void>
    errorMessage: ApiErrorMessage
}
export type AmmunitionResponse = Omit<Ammunition, 'id' | 'identificador' | 'logo'> & {
    identificador: number;
    logo: string;
};

export type AmmunitionListResponse = PaginatedResponse<AmmunitionResponse>;

export type AmmunitionEntity = Omit<AmmunitionResponse, 'identificador'> & { id: number };
