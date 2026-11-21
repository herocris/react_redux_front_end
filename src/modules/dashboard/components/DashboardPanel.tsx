import type { ReactNode } from 'react';
import { Alert, Box, Button, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';
import { getApiErrorText } from '../../../api/apiErrors';

export const DashboardPanel = ({ title, description, children, action, order }: {
    title: string; description?: string; children: ReactNode; action?: ReactNode; order?: number;
}) => <Card component="section" variant="outlined" sx={{ borderRadius: 3, minWidth: 0, height: '100%', order }}>
    <CardContent sx={{ p: { xs: 2, sm: 3 }, '&:last-child': { pb: 3 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems="start" gap={1} sx={{ mb: 2 }}>
            <Box sx={{ minWidth: 0 }}><Typography component="h2" variant="h6">{title}</Typography>
                {description && <Typography variant="body2" color="text.secondary" sx={{ mt: .5 }}>{description}</Typography>}</Box>
            {action}
        </Stack>
        {children}
    </CardContent>
</Card>;

export const DashboardQueryStatus = ({ pending, fetching, error, retry }: {
    pending: boolean; fetching: boolean; error: unknown; retry: () => void;
}) => <>
    {fetching && <LinearProgress aria-label={pending ? 'Cargando datos del panel' : 'Actualizando datos del panel'} sx={{ mb: 2 }} />}
    {pending && <Typography role="status" color="text.secondary">Cargando resumen…</Typography>}
    {!!error && <Alert severity="error" action={<Button color="inherit" onClick={retry}>Reintentar</Button>} sx={{ mb: 2 }}>{getApiErrorText(error)}</Alert>}
</>;
