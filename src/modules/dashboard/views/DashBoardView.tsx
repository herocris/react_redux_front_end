import { Alert, Box, Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { Link } from 'react-router';
import { GrapLayout } from '../../../shared/layout/GraphLayout';
import { useAppSelector } from '../../../hooks/hooks';
import { selectSessionUser } from '../../auth/selectors';
import { canAccess, type AccessDomain } from '../../auth/access';
import { useAccess } from '../../auth/hooks/useAccess';
import { useDashboard } from '../hooks/useDashboard';
import { DashboardPeriodForm } from '../components/DashboardPeriodForm';
import { ConfiscationOverview } from '../components/ConfiscationOverview';
import { SubconfiscationOverview } from '../components/SubconfiscationOverview';
import { RecentActivity } from '../components/RecentActivity';
import dayjs from 'dayjs';

const destinations: { domain: AccessDomain; path: string; title: string; description: string }[] = [
  { domain: 'confiscation', path: '/confiscation', title: 'Decomisos', description: 'Consulta los registros y sus detalles de drogas, armas y municiones.' },
  { domain: 'graph', path: '/graph', title: 'Gráficos', description: 'Consulta las cantidades registradas con los filtros de análisis disponibles.' },
  { domain: 'map', path: '/map', title: 'Mapa', description: 'Explora la ubicación de los registros mediante los filtros disponibles.' },
  { domain: 'drug', path: '/drug', title: 'Drogas', description: 'Consulta el catálogo de sustancias utilizado en los registros.' },
  { domain: 'weapon', path: '/weapon', title: 'Armas', description: 'Consulta el catálogo de armas utilizado en los registros.' },
  { domain: 'ammunition', path: '/ammunition', title: 'Municiones', description: 'Consulta el catálogo de municiones utilizado en los registros.' },
  { domain: 'drugPresentation', path: '/drugPresentation', title: 'Presentaciones de droga', description: 'Consulta las presentaciones utilizadas para registrar sustancias.' },
  { domain: 'user', path: '/user', title: 'Usuarios', description: 'Gestiona las cuentas y sus asignaciones según tus permisos.' },
  { domain: 'role', path: '/rol', title: 'Roles', description: 'Consulta los roles y sus permisos asignados.' },
  { domain: 'permission', path: '/permiso', title: 'Permisos', description: 'Consulta el catálogo de permisos de la aplicación.' },
  { domain: 'activity', path: '/actividad', title: 'Actividad', description: 'Consulta los eventos registrados por el sistema.' },
];

export const DashBoardView = () => {
  const user = useAppSelector(selectSessionUser);
  const available = destinations.filter(item => canAccess(user, item.domain));
  const confiscation = useAccess('confiscation');
  const map = useAccess('map');
  const activity = useAccess('activity');
  const { month, period, applyMonth } = useDashboard();

  return (
      <GrapLayout>
        <Stack spacing={3}>
          <Box>
            <Typography variant="overline" color="text.secondary">Gestión y análisis de decomisos</Typography>
            <Typography component="h1" variant="h4">Panel de inicio</Typography>
            <Typography color="text.secondary" sx={{ mt: 1 }}>Una mirada a los decomisos, su evolución y sus ubicaciones.</Typography>
          </Box>
          <Alert severity="info">Entorno de demostración. Los registros pueden incluir datos de ejemplo; no representan cifras oficiales.</Alert>
          {(confiscation.view || map.view) && <>
            <DashboardPeriodForm month={month} apply={applyMonth} />
            <Box><Typography component="h2" variant="subtitle1" fontWeight={600}>Del {dayjs(period.start_date).format('DD/MM/YYYY')} al {dayjs(period.end_date).format('DD/MM/YYYY')}</Typography>
              {month === dayjs().format('YYYY-MM') && <Typography variant="body2" color="text.secondary">El mes actual está en curso; sus cifras son parciales.</Typography>}</Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 1.25fr) minmax(0, 1fr)' }, gap: 3, alignItems: 'stretch' }}>
              {confiscation.view && <ConfiscationOverview period={period} />}
              {map.view && <SubconfiscationOverview period={period} canOpenDetail={confiscation.view} />}
            </Box>
          </>}
          {activity.view && <RecentActivity />}
          <Box component="section" aria-labelledby="dashboard-tools">
            <Typography id="dashboard-tools" component="h2" variant="h5" sx={{ mb: 2 }}>Herramientas disponibles</Typography>
            {available.length === 0 ? <Alert severity="info">No tienes herramientas habilitadas. Puedes actualizar tus permisos o cerrar sesión desde la barra superior.</Alert> :
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' }, gap: 2 }}>
                {available.map(item => <Card key={item.path} variant="outlined">
                  <CardContent sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Typography component="h3" variant="h6">{item.title}</Typography>
                    <Typography color="text.secondary" sx={{ flexGrow: 1 }}>{item.description}</Typography>
                    <Button component={Link} to={item.path} sx={{ alignSelf: 'flex-start' }}>Abrir {item.title.toLocaleLowerCase('es')}</Button>
                  </CardContent>
                </Card>)}
              </Box>}
          </Box>
          <Typography color="text.secondary" variant="body2">Los bloques consultan la API del entorno y se muestran según tus permisos. El resumen mensual incluye todos los decomisos del período; el mapa y sus tarjetas incluyen las coincidencias de las categorías actuales. El servidor valida cada operación.</Typography>
        </Stack>
      </GrapLayout>
  )
}
