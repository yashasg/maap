import { Button, Dialog, Icon, Modal, Row, Text, Tooltip, TooltipTrigger } from '@umami/react-zen';
import { useState } from 'react';
import { SegmentEditForm } from '@/app/(main)/websites/[websiteId]/segments/SegmentEditForm';
import { ControlledDialog } from '@/components/common/ControlledDialog';
import {
  useFilters,
  useFormat,
  useMessages,
  useMobile,
  useNavigation,
  useWebsiteSegmentQuery,
} from '@/components/hooks';
import { clearDashboardFilters } from '@/components/hooks/useFilterScope';
import { Bookmark, X } from '@/components/icons';
import { isSearchOperator, serializeSessionPropertyFilters } from '@/lib/params';

export function FilterBar({ websiteId }: { websiteId?: string }) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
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
    <Row
      gap
      alignItems="center"
      justifyContent="space-between"
      padding="2"
      backgroundColor="surface-sunken"
      wrap="wrap"
    >
      <Row
        alignItems="center"
        gap="2"
        wrap="wrap"
        maxWidth="100%"
        width={{ base: '100%', md: 'auto' }}
      >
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
                .map(v => formatValue(v, type || name))
                .join(', ');

          return (
            <FilterItem
              key={name}
              name={name}
              label={label}
              operator={operatorLabels[operator]}
              value={paramValue}
              onRemove={(name: string) => handleCloseFilter(name)}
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
      </Row>
      <Row alignItems="center" style={{ marginInlineStart: 'auto' }}>
        {canSaveSegment && (
          <TooltipTrigger delay={0}>
            <Button
              variant="zero"
              aria-label={t(labels.saveSegment)}
              onPress={() => setShowSaveSegment(true)}
            >
              <Icon>
                <Bookmark />
              </Icon>
            </Button>
            <Tooltip>
              <Text>{t(labels.saveSegment)}</Text>
            </Tooltip>
          </TooltipTrigger>
        )}
        {/* Controlled rather than a DialogTrigger: TooltipTrigger does not forward the trigger's click handler. */}
        <ControlledDialog>
          <Modal
            placement={isMobile ? 'fullscreen' : 'center'}
            isOpen={showSaveSegment}
            onOpenChange={setShowSaveSegment}
          >
            <Dialog
              title={t(labels.segment)}
              style={{
                width: isMobile ? '100%' : '800px',
                height: isMobile ? '100%' : undefined,
                minHeight: 300,
                maxHeight: isMobile ? '100%' : 'calc(100dvh - 40px)',
                overflowY: 'auto',
                padding: '32px',
              }}
            >
              {({ close }) => {
                return (
                  <SegmentEditForm
                    websiteId={websiteId}
                    onClose={close}
                    filters={filters}
                    sessionPropertyFilters={sessionPropertyFilters}
                  />
                );
              }}
            </Dialog>
          </Modal>
        </ControlledDialog>
        <TooltipTrigger delay={0}>
          <Button variant="zero" aria-label={t(labels.clearAll)} onPress={handleResetFilter}>
            <Icon>
              <X />
            </Icon>
            {isDashboard && t(labels.clearAll)}
          </Button>
          <Tooltip>
            <Text>{t(labels.clearAll)}</Text>
          </Tooltip>
        </TooltipTrigger>
      </Row>
    </Row>
  );
}

const truncate = { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } as const;

const FilterItem = ({ name, label, operator, value, onRemove }) => {
  const { t, labels } = useMessages();
  return (
    <Row
      border
      paddingX="2"
      paddingY="1"
      maxWidth="100%"
      color
      backgroundColor
      borderRadius
      alignItems="center"
      justifyContent="space-between"
      theme="dark"
    >
      <Row alignItems="center" gap="2" minWidth="0">
        <Row
          alignItems="center"
          gap="2"
          wrap="wrap"
          style={{ maxWidth: '500px', minWidth: 0, overflowWrap: 'anywhere' }}
        >
          <Text color="primary" weight="bold" title={label} style={truncate}>
            {label}
          </Text>
          <Text color="muted">{operator}</Text>
          <Text color="primary" weight="bold" title={value} style={truncate}>
            {value}
          </Text>
        </Row>
        <Button
          variant="zero"
          size="sm"
          aria-label={`${t(labels.remove)} ${label || name} ${operator} ${value}`}
          onPress={() => onRemove(name)}
        >
          <Icon size="xs">
            <X />
          </Icon>
        </Button>
      </Row>
    </Row>
  );
};
