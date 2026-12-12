'use client';
import { Column, Heading, Row, Text } from '@umami/react-zen';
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
    <Column gap="5">
      <Column gap="2">
        <WebsiteControls websiteId={websiteId} allowBounceFilter={true} />
        <Text size="sm" color="muted" role="status" aria-live="polite" style={{ maxWidth: '75ch' }}>
          Showing {scopeSummary}
        </Text>
      </Column>

      <section aria-labelledby="website-overview-ship">
        <Column gap="3">
          <Column gap="1">
            <Heading id="website-overview-ship" size="xl">
              What changed
            </Heading>
            <Text size="sm" color="muted" style={{ maxWidth: '70ch' }}>
              Compare unique people, sessions started, and pageviews loaded against the previous
              period.
            </Text>
          </Column>
          <WebsiteMetricsBar websiteId={websiteId} showChange={true} />
          <Panel minHeight="520px">
            <Row justifyContent="space-between" alignItems="center" wrap="wrap" gap="3">
              <Column gap="1">
                <Heading size="lg">Traffic over time</Heading>
                <Text size="sm" color="muted">
                  Unique people (visitors) and pageviews loaded per {dateRange.unit} — click any bar
                  to zoom in.
                </Text>
              </Column>
              <UnitFilter />
            </Row>
            <WebsiteChart
              websiteId={websiteId}
              showAnnotations
              allowBarDrill
              onAnnotationMoreClick={setAnnotationRange}
              legendActions={<AnnotationsButton websiteId={websiteId} />}
            />
          </Panel>
        </Column>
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
    </Column>
  );
}
