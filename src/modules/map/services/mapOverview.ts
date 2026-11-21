import { readId } from '../../../api/identifiers';
import type { MapItem } from '../types';

const amount = (value: unknown) => {
    const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) throw new Error('El mapa contiene una cantidad inválida.');
    return number;
};
export const summarizeMap = (items: MapItem[]) => {
    let drugGrams = 0, weapons = 0, ammunitions = 0, drugRecords = 0, weaponRecords = 0, ammunitionRecords = 0;
    const seen = new Set<number>();
    for (const item of items) {
        const id = readId(item.id);
        if (seen.has(id)) throw new Error('El mapa contiene decomisos repetidos.');
        seen.add(id);
        if (![item.drug_confiscations, item.weapon_confiscations, item.ammunition_confiscations].every(Array.isArray)) throw new Error('El resumen de subdecomisos está incompleto.');
        for (const row of item.drug_confiscations) { drugGrams += Math.round(amount(row.peso) * 100); drugRecords++; }
        for (const row of item.weapon_confiscations) { weapons += amount(row.cantidad); weaponRecords++; }
        for (const row of item.ammunition_confiscations) { ammunitions += amount(row.cantidad); ammunitionRecords++; }
    }
    const located = items.filter(item => Number.isFinite(item.latitud) && Math.abs(item.latitud) <= 90 &&
        Number.isFinite(item.longitud) && Math.abs(item.longitud) <= 180);
    return { items: located, unlocated: items.length - located.length, total: items.length,
        drugGrams: drugGrams / 100, weapons, ammunitions, drugRecords, weaponRecords, ammunitionRecords };
};
