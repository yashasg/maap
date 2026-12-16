'use client';
import { Stack, Text } from '@grafana/ui';
import { useState } from 'react';
import { ExpandedViewModal } from '@/app/(main)/websites/[websiteId]/ExpandedViewModal';
import { Panel } from '@/components/common/Panel';
import { useDateRange, useTimezone } from '@/components/hooks';
import { DialogButton } from '@/components/input/DialogButton';
import { UnitFilter } from '@/components/input/UnitFilter';
import type { AnnotationRange } from '@/lib/annotations';
import { AnnotationsButton } from './annotations/AnnotationsButton';
import { AnnotationsModal } from './annotations/AnnotationsModal';
import { WebsiteChart } from './WebsiteChart';
import { WebsiteControls } from './WebsiteControls';
import { useWebsiteScopeSummary } from './WebsiteHeader';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';
import { WebsitePanels } from './WebsitePanels';

export function WebsitePage({ websiteId }: { websiteId: string }) {
  const [annotationRange, setAnnotationRange] = useState<AnnotationRange | null>(null);
  const { timezone } = useTimezone();
  const { dateRange } = useDateRange({ timezone });
  const scopeSummary = useWebsiteScopeSummary(true);

  return (
    <Stack direction="column" gap={2.5}>
      <Stack direction="column">
        <WebsiteControls websiteId={websiteId} allowBounceFilter={true} />
        <div style={{ maxWidth: '75ch' }}>
          <Text variant="bodySmall" color="secondary" role="status" aria-live="polite">
            Showing {scopeSummary}
          </Text>
        </div>
      </Stack>

      <section aria-labelledby="website-overview-ship">
        <Stack direction="column" gap={1.5}>
          <Stack direction="column" gap={0.5}>
            <Text element="h2" variant="h3" id="website-overview-ship">
              What changed
            </Text>
            <div style={{ maxWidth: '70ch' }}>
              <Text variant="bodySmall" color="secondary">
                Compare unique people, sessions started, and pageviews loaded against the previous
                period.
              </Text>
            </div>
          </Stack>
          <WebsiteMetricsBar websiteId={websiteId} showChange={true} />
          <Panel minHeight="520px">
            <Stack gap={1.5} justifyContent="space-between" alignItems="center" wrap="wrap">
              <Stack direction="column" gap={0.5}>
                <Text element="h2" variant="h4">
                  Traffic over time
                </Text>
                <Text variant="bodySmall" color="secondary">
                  Unique people (visitors) and pageviews loaded per {dateRange.unit} — click any bar
                  to zoom in.
                </Text>
              </Stack>
              <UnitFilter />
            </Stack>
            <WebsiteChart
              websiteId={websiteId}
              showAnnotations
              allowBarDrill
              onAnnotationMoreClick={setAnnotationRange}
              legendActions={<AnnotationsButton websiteId={websiteId} />}
            />
          </Panel>
        </Stack>
      </section>

      <WebsitePanels websiteId={websiteId} />
      <ExpandedViewModal websiteId={websiteId} />
      <DialogButton
        isOpen={!!annotationRange}
        onOpenChange={isOpen => !isOpen && setAnnotationRange(null)}
        title={null}
        width="800px"
      >
        {({ close }) =>
          annotationRange && (
            <AnnotationsModal
              websiteId={websiteId}
              range={annotationRange}
              onClose={() => {
                close();
                setAnnotationRange(null);
              }}
            />
          )
        }
      </DialogButton>
    </Stack>
  );
}
