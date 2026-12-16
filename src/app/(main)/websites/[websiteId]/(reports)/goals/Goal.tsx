import { Grid, Stack, Text } from '@grafana/ui';
import { formatFilterSummary } from '@/app/(main)/boards/widgets/eventFilters';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useGoalQuery, useMessages, useNavigation } from '@/components/hooks';
import { File, User } from '@/components/icons';
import { SavedDefinitionEditButton } from '@/components/input/SavedDefinitionEditButton';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { EventFilterSpec } from '@/lib/types';
import { GoalEditForm } from './GoalEditForm';

export interface GoalProps {
  id: string;
  name: string;
  type: string;
  parameters: {
    name: string;
    type: string;
    value: string;
    filters?: EventFilterSpec[];
  };
  websiteId: string;
  startDate: Date;
  endDate: Date;
  allowEdit?: boolean;
}

export type GoalData = { num: number; total: number };

export function Goal({
  id,
  name,
  type,
  parameters,
  websiteId,
  startDate,
  endDate,
  allowEdit = true,
}: GoalProps) {
  const { t, labels } = useMessages();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { data, error, isLoading, isFetching } = useGoalQuery({
    websiteId,
    id,
    startDate,
    endDate,
    ...parameters,
  });
  const isPage = parameters?.type === 'path';
  const filterSummary = parameters.type === 'event' ? formatFilterSummary(parameters.filters) : '';

  return (
    <Grid gap={1.5}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12 }}>
        <Text variant="h4" weight="bold">
          {name}
        </Text>
        {allowEdit && !isSharePage && (
          <SavedDefinitionEditButton
            websiteId={websiteId}
            id={id}
            name={name}
            type={type}
            title={t(labels.goal)}
            minWidth="400px"
            minHeight="300px"
          >
            {({ close }) => <GoalEditForm id={id} websiteId={websiteId} onClose={close} />}
          </SavedDefinitionEditButton>
        )}
      </div>
      <LoadingPanel data={data} isLoading={isLoading} isFetching={isFetching} error={error}>
        <Stack gap={1.5} alignItems="center" justifyContent="space-between">
          <Text color="secondary">{t(isPage ? labels.viewedPage : labels.triggeredEvent)}</Text>
          <Text color="secondary">{t(labels.conversionRate)}</Text>
        </Stack>
        <Stack gap={1.5} alignItems="center" justifyContent="space-between" wrap>
          <Stack gap={1.5} alignItems="center" minWidth={0}>
            {isPage ? (
              <File size={16} aria-hidden />
            ) : (
              <Lightning width={16} height={16} aria-hidden />
            )}
            <Stack direction="column" gap={0.5} minWidth={0}>
              <span style={{ overflowWrap: 'anywhere' }}>{parameters.value}</span>
              {filterSummary && (
                <div style={{ overflowWrap: 'anywhere' }}>
                  <Text color="secondary" variant="bodySmall">
                    {filterSummary}
                  </Text>
                </div>
              )}
            </Stack>
          </Stack>
          <Stack gap={1.5} alignItems="center">
            <User size={16} aria-hidden />
            <Text title={`${data?.num} / ${data?.total}`}>{`${formatLongNumber(
              data?.num,
            )} / ${formatLongNumber(data?.total)}`}</Text>
          </Stack>
        </Stack>
        <Stack gap={3} alignItems="center">
          <progress
            value={data?.num || 0}
            aria-label={t(labels.conversionRate)}
            max={data?.total || 1}
            style={{ width: '100%', minWidth: 0 }}
          />
          <Text weight="bold" variant="h2">
            {data?.total ? Math.round((+data?.num / +data?.total) * 100) : '0'}%
          </Text>
        </Stack>
      </LoadingPanel>
    </Grid>
  );
}
