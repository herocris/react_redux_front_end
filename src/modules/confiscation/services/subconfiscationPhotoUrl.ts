import { getEnvVariables } from '../../../helpers/getEnvVariables';
import { getMediaUrl } from '../../../helpers/getMediaUrl';

export type SubconfiscationPhotoDomain = 'drugConfiscation' | 'weaponConfiscation' | 'ammunitionConfiscation';

export const subconfiscationPhotoUrl = (
    domain: SubconfiscationPhotoDomain,
    id: number | undefined,
    reference: string | File,
): string | undefined => {
    if (id === undefined || typeof reference !== 'string' || !reference.trim()) return undefined;
    return getMediaUrl(`${domain}/${id}/photo`, getEnvVariables().VITE_API_URL);
};
