import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { useDrugOptions } from '../../drug/queries/useDrugOptions';
import { useWeaponOptions } from '../../weapon/queries/useWeaponOptions';
import { useAmmunitionOptions } from '../../ammunition/queries/useAmmunitionOptions';
import { mapQueryOptions } from '../../map/queries/mapQueries';
import { summarizeMap } from '../../map/services/mapOverview';
import type { OverviewPeriod } from '../../confiscation/services/confiscationOverviewService';
import type { SubconfiscationMetric } from '../types';
import { DashboardPanel, DashboardQueryStatus } from './DashboardPanel';

const DashboardMap = lazy(() => import('./DashboardMap'));
const number = new Intl.NumberFormat('es', { maximumFractionDigits: 2 });

export const SubconfiscationOverview = ({ period, canOpenDetail }: { period: OverviewPeriod; canOpenDetail: boolean }) => {
    const drugs = useDrugOptions(), weapons = useWeaponOptions(), ammunitions = useAmmunitionOptions();
    const catalogs = [drugs.query, weapons.query, ammunitions.query];
    const ready = catalogs.every(query => query.isSuccess && !query.isError);
    const filters = { ...period, drugs: drugs.options.map(row => row.value), weapons: weapons.options.map(row => row.value), ammunitions: ammunitions.options.map(row => row.value) };
    const hasCategories = !!(filters.drugs.length + filters.weapons.length + filters.ammunitions.length);
    const query = useQuery({ ...mapQueryOptions(filters), enabled: ready && hasCategories, select: summarizeMap });
    const error = catalogs.find(query => query.error)?.error ?? query.error;
    const data = ready && !error ? (hasCategories ? query.data : summarizeMap([])) : undefined;
    const metrics: SubconfiscationMetric[] = [
        { name: 'Drogas', value: data?.drugGrams ?? 0, unit: 'gramos registrados', records: data?.drugRecords ?? 0, color: '#1251a4' },
        { name: 'Armas', value: data?.weapons ?? 0, unit: 'unidades registradas', records: data?.weaponRecords ?? 0, color: '#76339a' },
        { name: 'Municiones', value: data?.ammunitions ?? 0, unit: 'unidades registradas', records: data?.ammunitionRecords ?? 0, color: '#00665a' },
    ];
    const retry = () => { for (const catalog of catalogs) if (catalog.isError) void catalog.refetch(); if (ready && hasCategories) void query.refetch(); };
    const records = metrics.reduce((sum, item) => sum + item.records, 0);
    return <>
        <Box sx={{ gridColumn: '1 / -1', order: 0 }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
                {metrics.map(item => <Card key={item.name} sx={{ color: '#fff', borderRadius: 3, background: `linear-gradient(120deg, ${item.color}, ${item.color}dd)`, position: 'relative', overflow: 'hidden', '&::after': { content: '""', position: 'absolute', width: 130, height: 130, border: '22px solid #ffffff14', borderRadius: '50%', right: -35, bottom: -50, pointerEvents: 'none' } }}>
                    <CardContent><Typography component="h2" variant="subtitle1" fontWeight={600}>{item.name}</Typography>
                        <Typography variant="h3" component="p" sx={{ my: 1, fontWeight: 700, fontSize: { xs: '2rem', lg: '2.5rem' }, overflowWrap: 'anywhere' }}>{data ? number.format(item.value) : '—'}</Typography>
                        <Typography variant="body2">{item.unit}</Typography>
                        <Typography variant="body2" sx={{ mt: 2 }}>{data ? `${number.format(item.records)} subdecomisos en el mapa` : error ? 'No se pudo cargar' : 'Cargando datos…'}</Typography>
                    </CardContent>
                </Card>)}
            </Box>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Tarjetas y distribución: registros del mapa correspondientes a las categorías de los catálogos actuales. No incluyen categorías retiradas.</Typography>
        </Box>
        <DashboardPanel order={2} title="Ubicación de decomisos" description="Coincidencias del período para drogas, armas y municiones de los catálogos actuales."
            action={<Button size="small" onClick={() => { if (hasCategories) void query.refetch(); }} disabled={!ready || !hasCategories || query.isFetching}>Actualizar</Button>}>
            <DashboardQueryStatus pending={!error && (!ready || (hasCategories && query.isPending))} fetching={catalogs.some(q => q.isFetching) || query.isFetching} error={error} retry={retry} />
            {data && <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{number.format(data.total)} decomisos con coincidencias · {number.format(data.items.length)} ubicados</Typography>
                {data.unlocated > 0 && <Alert severity="warning" sx={{ mb: 2 }}>{data.unlocated} registros devueltos no tienen coordenadas válidas.</Alert>}
                {data.items.length ? <Suspense fallback={<LinearProgress aria-label="Cargando mapa" />}><DashboardMap items={data.items} canOpenDetail={canOpenDetail} /></Suspense> : <Alert severity="info">No hay ubicaciones que mostrar en este período.</Alert>}
            </>}
        </DashboardPanel>
        <DashboardPanel order={4} title="Distribución de subdecomisos" description="Proporción de registros del mapa por tipo, sin mezclar pesos y cantidades.">
            {!data ? <Typography color="text.secondary">La distribución estará disponible al cargar el mapa.</Typography> : records === 0 ? <Typography color="text.secondary">No hay subdecomisos en este período.</Typography> :
                <Stack spacing={3}>{metrics.map(item => <Box key={item.name}>
                    <Stack direction="row" justifyContent="space-between" gap={2}><Typography>{item.name}</Typography><Typography fontWeight={600}>{number.format(item.records)} · {number.format(item.records / records * 100)} %</Typography></Stack>
                    <LinearProgress variant="determinate" value={item.records / records * 100} aria-label={`${item.name}: ${item.records} subdecomisos`} sx={{ height: 10, borderRadius: 5, mt: 1, '& .MuiLinearProgress-bar': { backgroundColor: item.color } }} />
                </Box>)}</Stack>}
        </DashboardPanel>
    </>;
};
