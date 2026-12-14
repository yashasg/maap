import { Button, Checkbox, Row, Text } from '@umami/react-zen';
import { useState } from 'react';
import { useFilters, useMessages, useNavigation, usePropertyValuesQuery } from '@/components/hooks';
import { ListFilter } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { FilterEditForm } from '@/components/input/FilterEditForm';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import { filtersArrayToObject, serializeSessionPropertyFilters } from '@/lib/params';
import styles from './WebsiteFilterButton.module.css';

export function WebsiteFilterButton({
  websiteId,
  allowBounceFilter,
}: {
  websiteId?: string;
  allowBounceFilter?: boolean;
  position?: 'bottom' | 'top' | 'left' | 'right';
  alignment?: 'end' | 'center' | 'start';
}) {
  const { t, labels } = useMessages();
  const { updateParams, pathname, router, query } = useNavigation();
  const { filters: currentFilters, getEventPropertyParams } = useFilters();
  const [excludeBounce, setExcludeBounce] = useState(!!query.excludeBounce);
  const isOverview =
    /^\/teams\/[^/]+\/websites\/[^/]+$/.test(pathname) || /^\/share\/[^/]+$/.test(pathname);

  const handleChange = ({
    filters,
    eventPropertyFilters = [],
    sessionPropertyFilters = [],
    segment,
    cohort,
    match,
  }: any) => {
    const params = filtersArrayToObject(filters);
    const cleared = Object.fromEntries(currentFilters.map(f => [f.name, undefined]));
    const clearedSessionPropertyFilters = Object.fromEntries(
      Object.keys(query)
        .filter(key => /^spf\d+$/.test(key))
        .map(key => [key, undefined]),
    );
    const sessionPropertyParams = serializeSessionPropertyFilters(sessionPropertyFilters);

    const url = updateParams({
      ...cleared,
      ...clearedSessionPropertyFilters,
      ...params,
      ...getEventPropertyParams(eventPropertyFilters),
      ...sessionPropertyParams,
      segment,
      cohort,
      match,
      excludeBounce: excludeBounce ? 'true' : undefined,
    });

    router.push(url);
  };

  return (
    <DialogButton
      icon={<ListFilter />}
      label={t(labels.filter)}
      variant="outline"
      dialogClassName={styles.dialog}
    >
      {({ close }) => {
        return (
          <>
            {(isOverview || allowBounceFilter) && (
              <Row position="absolute" top="30px" right="30px">
                <Checkbox
                  value={excludeBounce ? 'true' : ''}
                  onChange={setExcludeBounce}
                  style={{ marginTop: '3px' }}
                >
                  {t(labels.excludeBounce)}
                </Checkbox>
              </Row>
            )}
            <FilterEditForm websiteId={websiteId} onChange={handleChange} onClose={close} />
          </>
        );
      }}
    </DialogButton>
  );
}

export function PlatformFilter({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams } = useNavigation();
  const { eventPropertyFilters, getEventPropertyParams } = useFilters();
  const { data, error, refetch } = usePropertyValuesQuery(
    'event',
    websiteId,
    'platform',
    DATA_TYPE.string,
  );
  const platforms = new Set<string>();
  for (const { value } of data ?? []) {
    if (typeof value === 'string' && value.trim() && !value.includes(',')) platforms.add(value);
  }

  if (error) {
    return (
      <Row alignItems="center" gap="2">
        <Text role="status">Could not load platforms.</Text>
        <Button size="sm" variant="outline" onPress={() => refetch()}>
          {t('appReportsNav.retry')}
        </Button>
      </Row>
    );
  }
  if (platforms.size < 2) return null;

  const active = eventPropertyFilters.filter(filter => filter.propertyName === 'platform');
  const select = (value: string) => {
    const next = eventPropertyFilters.filter(filter => filter.propertyName !== 'platform');
    if (value) {
      next.push({
        propertyName: 'platform',
        dataType: DATA_TYPE.string,
        operator: OPERATORS.equals,
        value,
      });
    }
    router.push(updateParams(getEventPropertyParams(next)), { scroll: false });
  };

  return (
    <Row role="group" aria-label="Platform" alignItems="center" wrap="wrap" gap="2" minWidth="0">
      <Text color="muted">Platform:</Text>
      {['', ...platforms].map(value => {
        const selected = value
          ? active.length === 1 &&
            active[0].operator === OPERATORS.equals &&
            active[0].dataType === DATA_TYPE.string &&
            active[0].value === value
          : !active.length;
        return (
          <Button
            key={value}
            size="sm"
            aria-pressed={selected}
            variant={selected ? 'primary' : 'outline'}
            onPress={() => select(value)}
            className={styles.platform}
          >
            {value || t(labels.all)}
          </Button>
        );
      })}
    </Row>
  );
}
