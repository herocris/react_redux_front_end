import { useState } from 'react';
import dayjs from 'dayjs';
import { overviewPeriod } from '../../confiscation/services/confiscationOverviewService';

export const useDashboard = () => {
    const [month, setMonth] = useState(() => dayjs().format('YYYY-MM'));
    const [period, setPeriod] = useState(() => overviewPeriod(month));
    const applyMonth = (value: string) => { const next = overviewPeriod(value); setMonth(value); setPeriod(next); };
    return { month, period, applyMonth };
};
