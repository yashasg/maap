import {
  Button,
  Checkbox,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Row,
  Text,
} from '@umami/react-zen';
import { useState } from 'react';
import { useFilters, useMessages, useNavigation, usePropertyValuesQuery } from '@/components/hooks';
import { ChevronDown, ListFilter } from '@/components/icons';
import { DialogButton } from '@/components/input/DialogButton';
import { FilterEditForm, type FilterEditFormProps } from '@/components/input/FilterEditForm';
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

  const handleChange: FilterEditFormProps['onChange'] = ({
    filters,
    eventPropertyFilters = [],
    sessionPropertyFilters = [],
    segment,
    cohort,
    match,
  }) => {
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

const INLINE_PLATFORMS = 4;

export function PlatformFilter({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams } = useNavigation();
  const { eventPropertyFilters, getEventPropertyParams } = useFilters();
  const { data, error, refetch, isFetching } = usePropertyValuesQuery(
    'event',
    websiteId,
    'platform',
    DATA_TYPE.string,
  );
  if (error || (data !== undefined && !Array.isArray(data))) {
    const status = error && 'status' in error ? error.status : undefined;
    const denied = status === 401 || status === 403;
    return (
      <Row alignItems="center" wrap="wrap" gap="2">
        <Text role="status">
          {denied ? t('appReportsNav.platform-denied') : t('appReportsNav.platform-error')}
        </Text>
        {!denied && (
          <Button size="sm" variant="outline" isDisabled={isFetching} onPress={() => refetch()}>
            {t('appReportsNav.retry')}
          </Button>
        )}
      </Row>
    );
  }
  const platforms = new Set<string>();
  for (const row of data ?? []) {
    const value = row?.value;
    if (typeof value === 'string' && value.trim() && !value.includes(',')) platforms.add(value);
  }
  if (platforms.size < 2) return null;

  const active = eventPropertyFilters.filter(filter => filter.propertyName === 'platform');
  const selected = !active.length
    ? ''
    : active.length === 1 &&
        active[0].operator === OPERATORS.equals &&
        active[0].dataType === DATA_TYPE.string
      ? active[0].value
      : undefined;
  const values = [...platforms];
  const shortcuts = values.slice(0, INLINE_PLATFORMS);
  const more = values.slice(INLINE_PLATFORMS);
  const selectedOverflow = more.includes(selected) ? selected : undefined;
  const label = t('appReportsNav.platform');
  const all = t(labels.all);
  const platformLabel = (value: string) => {
    if (value === 'web') return 'Web';
    if (value === all || (value === 'Web' && platforms.has('web'))) return `"${value}"`;
    return value || all;
  };
  const overflowLabel = selectedOverflow ? platformLabel(selectedOverflow) : undefined;
  const select = (value: string) => {
    if (value === selected) return;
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
    <Row
      role="group"
      aria-label={label}
      alignItems="center"
      wrap="wrap"
      gap="2"
      minWidth="0"
      maxWidth="100%"
    >
      <Text color="muted">{label}:</Text>
      {['', ...shortcuts].map(value => (
        <Button
          key={value}
          size="sm"
          aria-pressed={selected === value}
          variant="outline"
          onPress={() => select(value)}
          className={styles.platform}
        >
          <bdi title={platformLabel(value)}>{platformLabel(value)}</bdi>
        </Button>
      ))}
      {more.length > 0 && (
        <MenuTrigger>
          <Button
            variant="outline"
            size="sm"
            className={styles.platform}
            data-active={!!selectedOverflow}
          >
            <bdi title={overflowLabel}>{overflowLabel ?? t(labels.more)}</bdi>
            <ChevronDown size={14} aria-hidden />
          </Button>
          <Popover side="bottom" align="end">
            <Menu
              aria-label={label}
              className={styles.platformMenu}
              selectionMode="single"
              selectedKeys={selectedOverflow ? [selectedOverflow] : []}
            >
              {more.map(value => (
                <MenuItem key={value} id={value} onAction={() => select(value)}>
                  <bdi>{platformLabel(value)}</bdi>
                </MenuItem>
              ))}
            </Menu>
          </Popover>
        </MenuTrigger>
      )}
    </Row>
  );
}
