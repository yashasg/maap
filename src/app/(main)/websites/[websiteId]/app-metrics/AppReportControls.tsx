'use client';
import { Button, ButtonGroup, Dropdown, Menu, Modal, Spinner } from '@grafana/ui';
import { differenceInCalendarDays, endOfDay, startOfDay, subDays } from 'date-fns';
import { useTranslations } from 'next-intl';
import { lazy, Suspense, useState } from 'react';
import { useDateRange, useNavigation, useTimezone } from '@/components/hooks';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import styles from './AppReports.module.css';
import overview from './overview/Overview.module.css';
import { useOverviewZoom } from './overview/useOverview';

const TimezoneSetting = lazy(() =>
  import('@/app/(main)/settings/preferences/TimezoneSetting').then(module => ({
    default: module.TimezoneSetting,
  })),
);

export function AppReportControls({
  websiteId,
  allowDateFilter = true,
  allowCompare = false,
  compareToggle = false,
  refresh,
  refreshing,
}: {
  websiteId: string;
  allowDateFilter?: boolean;
  allowCompare?: boolean;
  compareToggle?: boolean;
  refresh?: () => void;
  refreshing?: boolean;
}) {
  const { query, router, updateParams } = useNavigation();
  const commitZoom = useOverviewZoom();
  const { timezone, canonicalizeTimezone } = useTimezone();
  const { isAllTime, dateRange, hasComparison } = useDateRange({ timezone });
  const [showTimezone, setShowTimezone] = useState(false);
  const t = useTranslations('appReportsNav');
  const label = useTranslations('label');
  const testTag = query.tag === 'test' || query.tag === 'eq.test';
  const enabled = query.testMode === 'true' || testTag;
  const comparing = query.compare === 'prev' || query.compare === 'yoy';
  const canCompare = compareToggle && allowDateFilter && !isAllTime && hasComparison;
  const zone = canonicalizeTimezone(timezone);
  const zoomOut = () => {
    const { startDate, endDate } = dateRange;
    const earlier =
      +startDate === +startOfDay(startDate) && +endDate === +endOfDay(endDate)
        ? subDays(startDate, differenceInCalendarDays(endDate, startDate) + 1)
        : new Date(+startDate - (+endDate - +startDate + 1));
    commitZoom(earlier, endDate);
  };
  return (
    <div
      className={refresh ? overview.toolbar : styles.controls}
      data-test-mode={enabled ? 'true' : 'false'}
    >
      {allowDateFilter && (
        <WebsiteDateFilter
          websiteId={websiteId}
          allowCompare={allowCompare || (canCompare && comparing)}
        />
      )}
      {canCompare && (
        <Button
          type="button"
          variant={comparing ? 'primary' : 'secondary'}
          aria-pressed={comparing}
          onClick={() =>
            router.push(
              updateParams({
                compare: comparing ? undefined : 'prev',
                page: undefined,
              }),
            )
          }
        >
          {comparing ? t('comparing') : label('compare')}
        </Button>
      )}
      <Button
        type="button"
        variant={enabled ? 'primary' : 'secondary'}
        aria-label={t('test-mode')}
        aria-pressed={enabled}
        onClick={() =>
          router.push(
            updateParams({
              testMode: enabled ? undefined : 'true',
              tag: testTag ? undefined : query.tag,
              page: undefined,
            }),
          )
        }
      >
        {enabled ? t('test-mode-on') : t('test-mode')}
      </Button>
      {refresh && (
        <>
          <div className={overview.rangeActions}>
            <ButtonGroup aria-label={t('range-actions')} role="group">
              <Button
                variant="secondary"
                aria-label={`${label('timezone')}: ${zone}`}
                onClick={() => setShowTimezone(true)}
              >
                {zone}
              </Button>
              {!isAllTime && (
                <Button
                  variant="secondary"
                  icon="search-minus"
                  aria-label={t('zoom-out')}
                  title={t('zoom-out')}
                  onClick={zoomOut}
                />
              )}
            </ButtonGroup>
          </div>
          <div className={overview.rangeMenu}>
            <Dropdown
              placement="bottom-end"
              overlay={
                <Menu ariaLabel={t('range-actions')}>
                  <Menu.Item
                    label={`${label('timezone')}: ${zone}`}
                    onClick={() => setShowTimezone(true)}
                  />
                  {!isAllTime && <Menu.Item label={t('zoom-out')} onClick={zoomOut} />}
                </Menu>
              }
            >
              <Button variant="secondary" icon="ellipsis-v" aria-label={t('range-actions')} />
            </Dropdown>
          </div>
          <Button
            variant="secondary"
            className={overview.refresh}
            icon="sync"
            aria-label={t('refresh-overview')}
            title={t('refresh-overview')}
            aria-busy={refreshing}
            disabled={refreshing}
            onClick={refresh}
          >
            <span
              className={overview.refreshLabel}
              data-alternate={refreshing ? label('refresh') : t('refreshing')}
            >
              <span>{refreshing ? t('refreshing') : label('refresh')}</span>
            </span>
          </Button>
          {showTimezone && (
            <Modal isOpen title={label('timezone')} onDismiss={() => setShowTimezone(false)}>
              <Suspense fallback={<Spinner />}>
                <TimezoneSetting />
              </Suspense>
            </Modal>
          )}
        </>
      )}
    </div>
  );
}
