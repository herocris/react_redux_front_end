import { useMediaQuery, useTheme } from '@mui/material';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { MonthlyConfiscations } from '../../confiscation/services/confiscationOverviewService';

export default function DashboardBars({ data }: { data: MonthlyConfiscations[] }) {
    const theme = useTheme();
    const compact = useMediaQuery(theme.breakpoints.down('sm'));
    return <ResponsiveContainer width="100%" height={310} minWidth={0}>
        <BarChart data={data} margin={{ left: -20, right: 8, top: 16, bottom: 25 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke={theme.palette.divider} />
            <XAxis dataKey="label" tick={{ fill: theme.palette.text.secondary, fontSize: 11 }} angle={-40} textAnchor="end" interval={compact ? 1 : 0} tickLine={false} />
            <YAxis allowDecimals={false} domain={[0, (max: number) => Math.max(max, 1)]} tick={{ fill: theme.palette.text.secondary, fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip contentStyle={{ background: theme.palette.background.paper, borderColor: theme.palette.divider, color: theme.palette.text.primary }} cursor={{ fill: theme.palette.action.hover }} />
            <Bar name="Decomisos" dataKey="count" fill={theme.palette.primary.main} radius={[5, 5, 0, 0]} maxBarSize={36} isAnimationActive={false} />
        </BarChart>
    </ResponsiveContainer>;
}
