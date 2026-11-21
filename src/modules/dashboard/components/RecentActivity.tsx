import { useQuery } from '@tanstack/react-query';
import { Button, Divider, Stack, Typography } from '@mui/material';
import { Link } from 'react-router';
import { activityListOptions } from '../../activity/queries/activityQueries';
import { DashboardPanel, DashboardQueryStatus } from './DashboardPanel';

const params = { page: 1, per_page: 5, sortBy: 'fecha', orderType: 'desc', search_by: '', valueSearch: '' };
export const RecentActivity = () => {
    const query = useQuery(activityListOptions(params));
    return <DashboardPanel title="Actividad reciente" description="Últimos eventos del sistema; este bloque es independiente del período de análisis."
        action={<Button component={Link} to="/actividad" size="small">Ver actividad</Button>}>
        <DashboardQueryStatus pending={query.isPending} fetching={query.isFetching} error={query.error} retry={() => { void query.refetch(); }} />
        {!query.isError && query.data && <Stack spacing={2} divider={<Divider />}>
            {query.data.rows.length === 0 ? <Typography color="text.secondary">No hay actividad registrada.</Typography> : query.data.rows.map(row => <Stack key={row.id} direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="space-between">
                <div><Typography fontWeight={600}>{row.tipo_de_evento}</Typography><Typography variant="body2" color="text.secondary">{row.descripcion || 'Evento registrado'} · {row.usuario}</Typography></div>
                <Typography variant="body2" color="text.secondary">{row.fecha}</Typography>
            </Stack>)}
        </Stack>}
    </DashboardPanel>;
};
