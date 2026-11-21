import { lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Alert, Box, Button, Chip, LinearProgress, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { Link } from 'react-router';
import dayjs from 'dayjs';
import { confiscationOverviewOptions } from '../../confiscation/queries/confiscationOverviewQueries';
import type { OverviewPeriod } from '../../confiscation/services/confiscationOverviewService';
import { DashboardPanel, DashboardQueryStatus } from './DashboardPanel';

const DashboardBars = lazy(() => import('./DashboardBars'));
const number = new Intl.NumberFormat('es');

export const ConfiscationOverview = ({ period }: { period: OverviewPeriod }) => {
    const query = useQuery(confiscationOverviewOptions(period));
    // A failed refresh must not present stale aggregates as current totals.
    const data = query.isError ? undefined : query.data;
    return <>
        <DashboardPanel order={1} title="Decomisos por mes" description="Número de hechos registrados; cada decomiso se cuenta una sola vez."
            action={<Button size="small" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>Actualizar</Button>}>
            <DashboardQueryStatus pending={query.isPending} fetching={query.isFetching} error={query.error} retry={() => { void query.refetch(); }} />
            {data && <>
                <Chip label={`${number.format(data.total)} decomisos en el período`} color="primary" variant="outlined" sx={{ mb: 1 }} />
                {data.total === 0 ? <Alert severity="info">No hay decomisos en este período.</Alert> :
                    <Suspense fallback={<LinearProgress aria-label="Cargando gráfico" />}><DashboardBars data={data.monthly} /></Suspense>}
                <Box component="details" sx={{ mt: 2 }}><Box component="summary" sx={{ cursor: 'pointer', color: 'text.secondary' }}>Ver datos mensuales</Box>
                    <TableContainer><Table size="small" aria-label="Decomisos por mes"><TableHead><TableRow><TableCell>Mes</TableCell><TableCell align="right">Decomisos</TableCell></TableRow></TableHead>
                        <TableBody>{data.monthly.map(row => <TableRow key={row.month}><TableCell>{row.label}</TableCell><TableCell align="right">{number.format(row.count)}</TableCell></TableRow>)}</TableBody></Table></TableContainer>
                </Box>
            </>}
        </DashboardPanel>
        <DashboardPanel order={3} title="Municipios con más decomisos" description="Cinco primeros del período, diferenciados por departamento.">
            {!data ? <Typography color="text.secondary">El ranking estará disponible al cargar el resumen mensual.</Typography> : data.total === 0 ? <Typography color="text.secondary">Sin municipios para comparar.</Typography> :
                <Stack component="ol" gap={2.5} sx={{ pl: 3, my: 0 }}>{data.municipalities.map(row => <Box component="li" key={JSON.stringify([row.department, row.municipality])}>
                    <Stack direction="row" justifyContent="space-between" gap={2}><Box><Typography fontWeight={600}>{row.municipality}</Typography><Typography variant="body2" color="text.secondary">{row.department}</Typography></Box>
                        <Typography fontWeight={700}>{number.format(row.count)}</Typography></Stack>
                    <LinearProgress aria-label={`${row.municipality}, ${row.department}: ${row.count} decomisos`} variant="determinate" value={row.count / data.municipalities[0].count * 100} sx={{ height: 7, borderRadius: 4, mt: 1 }} />
                </Box>)}</Stack>}
        </DashboardPanel>
        <Box sx={{ gridColumn: '1 / -1', order: 5 }}><DashboardPanel title="Decomisos recientes" description="Los cinco hechos con fecha más reciente dentro del período."
            action={<Button component={Link} to="/confiscation" size="small">Ver todos</Button>}>
            {data && data.recent.length > 0 ? <>
                <Stack spacing={2} sx={{ display: { xs: 'flex', sm: 'none' } }}>{data.recent.map(row => <Box key={row.id} sx={{ borderBottom: 1, borderColor: 'divider', pb: 2, overflowWrap: 'anywhere' }}>
                    <Typography variant="body2" color="text.secondary">{dayjs(row.fecha).format('DD/MM/YYYY')}</Typography>
                    <Typography fontWeight={600}>{row.municipalidad} · {row.departamento}</Typography>
                    <Typography variant="body2" sx={{ my: 1 }}>{row.observacion}</Typography>
                    <Button component={Link} to={`/confiscation/detail/${row.id}`} size="small">Ver decomiso {row.id}</Button>
                </Box>)}</Stack>
                <TableContainer sx={{ display: { xs: 'none', sm: 'block' } }}><Table size="small" aria-label="Decomisos recientes" sx={{ '& td, & th': { whiteSpace: 'normal', overflowWrap: 'anywhere' } }}>
                <TableHead><TableRow><TableCell>Fecha</TableCell><TableCell>Ubicación</TableCell><TableCell>Observación</TableCell><TableCell><Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>Detalle</Box></TableCell></TableRow></TableHead>
                <TableBody>{data.recent.map(row => <TableRow key={row.id} hover>
                    <TableCell>{dayjs(row.fecha).format('DD/MM/YYYY')}</TableCell><TableCell>{row.municipalidad}<Typography variant="caption" display="block" color="text.secondary">{row.departamento}</Typography></TableCell>
                    <TableCell sx={{ maxWidth: 360 }}>{row.observacion}</TableCell><TableCell><Button component={Link} to={`/confiscation/detail/${row.id}`} size="small" aria-label={`Ver decomiso ${row.id}`}>Ver</Button></TableCell>
                </TableRow>)}</TableBody></Table></TableContainer>
            </> : <Typography color="text.secondary">{data ? 'No hay decomisos en este período.' : 'Los registros estarán disponibles al cargar el resumen mensual.'}</Typography>}
        </DashboardPanel></Box>
    </>;
};
