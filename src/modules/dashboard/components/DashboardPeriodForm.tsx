import { Button, Stack, TextField, Typography } from '@mui/material';
import { useForm } from 'react-hook-form';
import dayjs from 'dayjs';

export const DashboardPeriodForm = ({ month, apply }: { month: string; apply: (month: string) => void }) => {
    const { register, handleSubmit, formState: { errors } } = useForm<{ month: string }>({ defaultValues: { month } });
    const max = dayjs().format('YYYY-MM');
    return <Stack component="form" onSubmit={handleSubmit(values => apply(values.month))} direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
        <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1 }}>Explora los doce meses que terminan en el mes elegido.</Typography>
        <TextField label="Mes final" type="month" size="small" {...register('month', { required: 'Elige un mes.',
            validate: value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= max || 'Elige un mes válido que no sea futuro.' })}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { max, 'aria-describedby': errors.month ? 'dashboard-month-error' : undefined },
                formHelperText: { id: 'dashboard-month-error' } }} error={!!errors.month} helperText={errors.month?.message} />
        <Button type="submit" variant="contained" sx={{ whiteSpace: 'nowrap' }}>Aplicar período</Button>
    </Stack>;
};
