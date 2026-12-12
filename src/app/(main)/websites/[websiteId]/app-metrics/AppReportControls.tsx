'use client';
import { useTranslations } from 'next-intl';
import { useDateRange, useNavigation } from '@/components/hooks';
import { WebsiteDateFilter } from '@/components/input/WebsiteDateFilter';
import styles from './AppReports.module.css';

export function AppReportControls({
  websiteId,
  allowDateFilter = true,
  allowCompare = false,
  compareToggle = false,
}: {
  websiteId: string;
  allowDateFilter?: boolean;
  allowCompare?: boolean;
  compareToggle?: boolean;
}) {
  const { query, router, updateParams } = useNavigation();
  const { isAllTime } = useDateRange();
  const t = useTranslations('appReportsNav');
  const testTag = query.tag === 'test' || query.tag === 'eq.test';
  const enabled = query.testMode === 'true' || testTag;
  const comparing = query.compare === 'prev' || query.compare === 'yoy';
  return (
    <div className={styles.controls} data-test-mode={enabled ? 'true' : 'false'}>
      {allowDateFilter && (
        <WebsiteDateFilter
          websiteId={websiteId}
          allowCompare={allowCompare || (compareToggle && comparing)}
        />
      )}
      {compareToggle && allowDateFilter && !isAllTime && (
        <button
          type="button"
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
          {comparing ? 'Comparing' : 'Compare'}
        </button>
      )}
      <button
        type="button"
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
        {enabled ? t('test-mode-on') : `+ ${t('test-mode')}`}
      </button>
    </div>
  );
}
