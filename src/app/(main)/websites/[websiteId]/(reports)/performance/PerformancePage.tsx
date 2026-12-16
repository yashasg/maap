'use client';
import { Stack } from '@grafana/ui';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useDateRange, useTimezone } from '@/components/hooks';
import { Performance } from './Performance';

export function PerformancePage({ websiteId }: { websiteId: string }) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <Performance websiteId={websiteId} startDate={startDate} endDate={endDate} unit={unit} />
    </Stack>
  );
}
