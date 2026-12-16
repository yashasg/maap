import { Box, Button, Stack, Text } from '@grafana/ui';
import { useState } from 'react';
import { clientComponent } from '@/app/clientComponent';
import {
  useFilters,
  useFormat,
  useMessages,
  useNavigation,
  useWebsiteSegmentQuery,
} from '@/components/hooks';
import { clearDashboardFilters } from '@/components/hooks/useFilterScope';
import { Bookmark, X } from '@/components/icons';
import { isSearchOperator, serializeSessionPropertyFilters } from '@/lib/params';
import { DialogButton } from './DialogButton';

const SegmentEditForm = clientComponent(
  async () =>
    (await import('@/app/(main)/websites/[websiteId]/segments/SegmentEditForm')).SegmentEditForm,
);

export function FilterBar({ websiteId }: { websiteId?: string }) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { router, pathname, updateParams, replaceParams, query } = useNavigation();
  const { segment, cohort } = query;
  const {
    filters,
    eventPropertyFilters,
    sessionPropertyFilters,
    operatorLabels,
    isDashboard,
    getEventPropertyParams,
  } = useFilters();
  const { data, isLoading } = useWebsiteSegmentQuery(websiteId, segment || cohort);
  const [showSaveSegment, setShowSaveSegment] = useState(false);
  const canSaveSegment =
    !!websiteId &&
    (filters.length > 0 || sessionPropertyFilters.length > 0) &&
    eventPropertyFilters.length === 0 &&
    !segment &&
    !cohort &&
    !pathname.includes('/share');

  const handleCloseFilter = (param: string) => {
    router.push(updateParams({ [param]: undefined }));
  };

  const handleResetFilter = () => {
    router.push(
      isDashboard
        ? updateParams(clearDashboardFilters(query))
        : replaceParams({ testMode: query.testMode }),
    );
  };

  const handleSessionPropertyFilterRemove = (index: number) => {
    const clearedSessionPropertyFilters = Object.fromEntries(
      Object.keys(query)
        .filter(key => /^spf\d+$/.test(key))
        .map(key => [key, undefined]),
    );
    const nextSessionPropertyFilters = sessionPropertyFilters.filter((_, i) => i !== index);

    router.push(
      updateParams({
        ...clearedSessionPropertyFilters,
        ...serializeSessionPropertyFilters(nextSessionPropertyFilters),
      }),
    );
  };

  const handleEventPropertyFilterRemove = (index: number) => {
    const nextEventPropertyFilters = eventPropertyFilters.filter((_, i) => i !== index);
    router.push(updateParams(getEventPropertyParams(nextEventPropertyFilters)));
  };

  const handleSegmentRemove = (type: string) => {
    router.push(updateParams({ [type]: undefined }));
  };

  if (
    !filters.length &&
    !eventPropertyFilters.length &&
    !sessionPropertyFilters.length &&
    !segment &&
    !cohort
  ) {
    return null;
  }

  return (
    <Box padding={1} backgroundColor="secondary">
      <Stack alignItems="center" justifyContent="space-between" gap={1} wrap="wrap">
        <Stack alignItems="center" gap={1} wrap="wrap" maxWidth="100%" grow={1}>
          {segment && !isLoading && (
            <FilterItem
              name="segment"
              label={t(labels.segment)}
              value={data?.name || segment}
              operator={operatorLabels.eq}
              onRemove={() => handleSegmentRemove('segment')}
            />
          )}
          {cohort && !isLoading && (
            <FilterItem
              name="cohort"
              label={t(labels.cohort)}
              value={data?.name || cohort}
              operator={operatorLabels.eq}
              onRemove={() => handleSegmentRemove('cohort')}
            />
          )}
          {filters.map(filter => {
            const { name, type, label, operator, value } = filter;
            const paramValue = isSearchOperator(operator)
              ? value
              : String(value)
                  .split(',')
                  .map(item => formatValue(item, type || name))
                  .join(', ');

            return (
              <FilterItem
                key={name}
                name={name}
                label={label}
                operator={operatorLabels[operator]}
                value={paramValue}
                onRemove={handleCloseFilter}
              />
            );
          })}
          {eventPropertyFilters.map((filter, index) => (
            <FilterItem
              key={`epf${index}`}
              name={`epf${index}`}
              label={`${t(labels.eventProperties)}: ${filter.propertyName}`}
              operator={operatorLabels[filter.operator]}
              value={filter.value}
              onRemove={() => handleEventPropertyFilterRemove(index)}
            />
          ))}
          {sessionPropertyFilters.map((filter, index) => (
            <FilterItem
              key={`spf${index}`}
              name={`spf${index}`}
              label={`${t(labels.sessionData)}: ${filter.propertyName}`}
              operator={operatorLabels[filter.operator]}
              value={filter.value}
              onRemove={() => handleSessionPropertyFilterRemove(index)}
            />
          ))}
        </Stack>
        <div style={{ marginInlineStart: 'auto' }}>
          <Stack alignItems="center" gap={0.5}>
            {canSaveSegment && (
              <Button
                variant="secondary"
                fill="text"
                aria-label={t(labels.saveSegment)}
                tooltip={t(labels.saveSegment)}
                onClick={() => setShowSaveSegment(true)}
              >
                <Bookmark />
              </Button>
            )}
            <DialogButton
              isOpen={showSaveSegment}
              onOpenChange={setShowSaveSegment}
              title={t(labels.segment)}
              width="800px"
              minHeight="300px"
            >
              {({ close }) => (
                <SegmentEditForm
                  websiteId={websiteId}
                  onClose={close}
                  filters={filters}
                  sessionPropertyFilters={sessionPropertyFilters}
                />
              )}
            </DialogButton>
            <Button
              variant="secondary"
              fill="text"
              aria-label={t(labels.clearAll)}
              tooltip={t(labels.clearAll)}
              onClick={handleResetFilter}
            >
              <X />
              {isDashboard && t(labels.clearAll)}
            </Button>
          </Stack>
        </div>
      </Stack>
    </Box>
  );
}

const FilterItem = ({
  name,
  label,
  operator,
  value,
  onRemove,
}: {
  name: string;
  label: string;
  operator: string;
  value: string;
  onRemove: (name: string) => void;
}) => {
  const { t, labels } = useMessages();

  return (
    <Box
      display="flex"
      gap={1}
      paddingX={1}
      paddingY={0.5}
      maxWidth="100%"
      backgroundColor="primary"
      borderStyle="solid"
      borderColor="weak"
      borderRadius="default"
      alignItems="center"
    >
      <Stack alignItems="center" gap={1} wrap="wrap" minWidth={0}>
        <Text weight="bold" title={label} truncate>
          {label}
        </Text>
        <Text color="secondary">{operator}</Text>
        <Text weight="bold" title={value} truncate>
          {value}
        </Text>
      </Stack>
      <Button
        variant="secondary"
        fill="text"
        size="sm"
        aria-label={`${t(labels.remove)} ${label || name} ${operator} ${value}`}
        onClick={() => onRemove(name)}
      >
        <X />
      </Button>
    </Box>
  );
};
