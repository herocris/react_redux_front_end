type ResourceEnvelope<T> = {
    success: boolean;
    message: string;
    data: T;
};

export type ResourceResponse<T extends object> = T | ResourceEnvelope<T>;
export type UpdateResponse<T extends object> = T | Omit<ResourceEnvelope<T>, 'data'> & { data?: T | null };

export function readResource<T extends object>(response: ResourceResponse<T>): T {
    if ('success' in response && 'data' in response) {
        if (!response.success) throw { error: response.message };
        return response.data;
    }
    return response;
}

export function readUpdatedResource<T extends { identificador: number }, Entity>(
    response: { status: number; data: UpdateResponse<T> },
    map: (resource: T) => Entity,
): Entity | undefined {
    if (response.status === 204) return undefined;
    const body = response.data;
    if ('success' in body) {
        if (!body.success) throw { error: body.message };
        // The forms refetch after saving, so an explicit acknowledgement is enough.
        return body.data?.identificador === undefined ? undefined : map(body.data);
    }
    return map(body);
}
