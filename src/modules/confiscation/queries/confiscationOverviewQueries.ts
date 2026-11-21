import { queryOptions } from '@tanstack/react-query';
import { confiscationKeys } from './confiscationQueries';
import { getConfiscationOverview, type OverviewPeriod } from '../services/confiscationOverviewService';

export const confiscationOverviewOptions = (period: OverviewPeriod) => queryOptions({
    queryKey: [...confiscationKeys.all, 'overview', period] as const,
    queryFn: ({ signal }) => getConfiscationOverview(period, signal),
});
