'use client';
import { Stack } from '@grafana/ui';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { Revenue, useRevenueReport } from './Revenue';

export function RevenuePage({ websiteId }: { websiteId: string }) {
  const report = useRevenueReport(websiteId);

  return (
    <Stack direction="column" gap={1.5}>
      <WebsiteControls websiteId={websiteId} />
      <Revenue {...report} />
    </Stack>
  );
}
