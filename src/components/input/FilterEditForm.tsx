import { Button, Stack, Tab, TabContent, TabsBar } from '@grafana/ui';
import { type KeyboardEvent, useId, useState } from 'react';
import { useFilters, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { FieldFilters } from '@/components/input/FieldFilters';
import { SegmentFilters } from '@/components/input/SegmentFilters';
import { PropertyFilters } from '@/components/property-data/PropertyFilters';
import type { EventPropertyFilter, SessionPropertyFilter } from '@/lib/types';

export interface FilterEditFormProps {
  websiteId?: string;
  onChange?: (params: {
    filters: any[];
    eventPropertyFilters: EventPropertyFilter[];
    sessionPropertyFilters: SessionPropertyFilter[];
    segment?: string;
    cohort?: string;
    match?: string;
  }) => void;
  onClose?: () => void;
}

type FilterTab = 'fields' | 'segments' | 'cohorts' | 'event-properties' | 'session-data';

export function FilterEditForm({ websiteId, onChange, onClose }: FilterEditFormProps) {
  const {
    query: { segment, cohort, match },
    pathname,
  } = useNavigation();
  const { filters, eventPropertyFilters, sessionPropertyFilters, allowEventProperties } =
    useFilters();
  const { t, labels } = useMessages();
  const [currentFilters, setCurrentFilters] = useState(filters);
  const [currentEventPropertyFilters, setCurrentEventPropertyFilters] =
    useState(eventPropertyFilters);
  const [currentSessionPropertyFilters, setCurrentSessionPropertyFilters] =
    useState(sessionPropertyFilters);
  const [currentSegment, setCurrentSegment] = useState(segment);
  const [currentCohort, setCurrentCohort] = useState(cohort);
  const [currentMatch, setCurrentMatch] = useState<string>(match || 'all');
  const [activeTab, setActiveTab] = useState<FilterTab>('fields');
  const tabsId = useId();
  const { isMobile } = useMobile();
  const isPixelLink = !websiteId || pathname.includes('/pixels') || pathname.includes('/links');
  const excludeEvent =
    !pathname.endsWith('/events') &&
    !pathname.endsWith('/replays') &&
    !pathname.endsWith('/heatmaps');
  const isPerformance = pathname.includes('/performance');

  const excludedFields = isPixelLink
    ? ['path', 'title', 'hostname', 'distinctId', 'tag', 'event']
    : isPerformance
      ? [
          'referrer',
          'query',
          'event',
          'tag',
          'distinctId',
          'utmSource',
          'utmMedium',
          'utmCampaign',
          'utmContent',
          'utmTerm',
        ]
      : excludeEvent
        ? ['event']
        : [];

  const handleReset = () => {
    setCurrentFilters([]);
    setCurrentEventPropertyFilters([]);
    setCurrentSessionPropertyFilters([]);
    setCurrentSegment(undefined);
    setCurrentCohort(undefined);
    setCurrentMatch('all');
  };

  const handleSave = () => {
    onChange?.({
      filters: currentFilters.filter(f => f.value),
      eventPropertyFilters: currentEventPropertyFilters.filter(f => f.value),
      sessionPropertyFilters: currentSessionPropertyFilters.filter(f => f.value),
      segment: currentSegment,
      cohort: currentCohort,
      match: currentMatch !== 'all' ? currentMatch : undefined,
    });
    onClose?.();
  };

  const handleSegmentChange = (id: string, type: string) => {
    setCurrentSegment(type === 'segment' ? id : undefined);
    setCurrentCohort(type === 'cohort' ? id : undefined);
  };

  const panelStyle = { flex: 1, minHeight: 0, overflowY: 'auto' as const };
  const tabId = (tab: FilterTab) => `${tabsId}-${tab}-tab`;
  const panelId = (tab: FilterTab) => `${tabsId}-${tab}-panel`;
  const handleTabsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;

    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]:not([aria-disabled="true"])'),
    );
    const currentIndex = tabs.indexOf(document.activeElement as HTMLElement);
    if (currentIndex < 0 || !tabs.length) return;

    event.preventDefault();
    const nextIndex =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  };

  return (
    <div
      style={{
        display: 'flex',
        flex: 1,
        flexDirection: 'column',
        gap: 24,
        minHeight: 0,
        width: isMobile ? 'auto' : 800,
      }}
    >
      <div
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          gap: 16,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        <TabsBar
          onKeyDown={handleTabsKeyDown}
          style={{
            overflowX: isMobile ? 'auto' : undefined,
            overflowY: 'hidden',
            flexWrap: 'nowrap',
            scrollbarWidth: isMobile ? 'none' : undefined,
          }}
        >
          <Tab
            id={tabId('fields')}
            aria-controls={panelId('fields')}
            label={t(labels.fields)}
            active={activeTab === 'fields'}
            tabIndex={activeTab === 'fields' ? 0 : -1}
            onChangeTab={() => setActiveTab('fields')}
          />
          {!isPixelLink && (
            <>
              <Tab
                id={tabId('segments')}
                aria-controls={panelId('segments')}
                label={t(labels.segments)}
                active={activeTab === 'segments'}
                tabIndex={activeTab === 'segments' ? 0 : -1}
                onChangeTab={() => setActiveTab('segments')}
              />
              <Tab
                id={tabId('cohorts')}
                aria-controls={panelId('cohorts')}
                label={t(labels.cohorts)}
                active={activeTab === 'cohorts'}
                tabIndex={activeTab === 'cohorts' ? 0 : -1}
                onChangeTab={() => setActiveTab('cohorts')}
              />
              {websiteId && allowEventProperties && (
                <Tab
                  id={tabId('event-properties')}
                  aria-controls={panelId('event-properties')}
                  label={t(labels.eventProperties)}
                  active={activeTab === 'event-properties'}
                  tabIndex={activeTab === 'event-properties' ? 0 : -1}
                  onChangeTab={() => setActiveTab('event-properties')}
                />
              )}
              {websiteId && (
                <Tab
                  id={tabId('session-data')}
                  aria-controls={panelId('session-data')}
                  label={t(labels.sessionData)}
                  active={activeTab === 'session-data'}
                  tabIndex={activeTab === 'session-data' ? 0 : -1}
                  onChangeTab={() => setActiveTab('session-data')}
                />
              )}
            </>
          )}
        </TabsBar>
        {activeTab === 'fields' && (
          <TabContent
            id={panelId('fields')}
            role="tabpanel"
            aria-labelledby={tabId('fields')}
            tabIndex={0}
            style={panelStyle}
          >
            <FieldFilters
              websiteId={websiteId}
              value={currentFilters}
              match={currentMatch}
              onChange={setCurrentFilters}
              onMatchChange={setCurrentMatch}
              exclude={excludedFields}
            />
          </TabContent>
        )}
        {activeTab === 'segments' && !isPixelLink && websiteId && (
          <TabContent
            id={panelId('segments')}
            role="tabpanel"
            aria-labelledby={tabId('segments')}
            tabIndex={0}
            style={panelStyle}
          >
            <SegmentFilters
              websiteId={websiteId}
              segmentId={currentSegment}
              onChange={handleSegmentChange}
            />
          </TabContent>
        )}
        {activeTab === 'cohorts' && !isPixelLink && websiteId && (
          <TabContent
            id={panelId('cohorts')}
            role="tabpanel"
            aria-labelledby={tabId('cohorts')}
            tabIndex={0}
            style={panelStyle}
          >
            <SegmentFilters
              type="cohort"
              websiteId={websiteId}
              segmentId={currentCohort}
              onChange={handleSegmentChange}
            />
          </TabContent>
        )}
        {activeTab === 'event-properties' && !isPixelLink && websiteId && allowEventProperties && (
          <TabContent
            id={panelId('event-properties')}
            role="tabpanel"
            aria-labelledby={tabId('event-properties')}
            tabIndex={0}
            style={panelStyle}
          >
            <PropertyFilters
              source="event"
              websiteId={websiteId}
              value={currentEventPropertyFilters}
              onChange={setCurrentEventPropertyFilters}
            />
          </TabContent>
        )}
        {activeTab === 'session-data' && !isPixelLink && websiteId && (
          <TabContent
            id={panelId('session-data')}
            role="tabpanel"
            aria-labelledby={tabId('session-data')}
            tabIndex={0}
            style={panelStyle}
          >
            <PropertyFilters
              source="session"
              websiteId={websiteId}
              value={currentSessionPropertyFilters}
              onChange={setCurrentSessionPropertyFilters}
            />
          </TabContent>
        )}
      </div>
      <div style={isMobile ? { paddingBottom: 16 } : undefined}>
        <Stack alignItems="center" justifyContent="space-between" gap={1}>
          <Button variant="secondary" onClick={handleReset}>
            {t(labels.reset)}
          </Button>
          <Stack alignItems="center" justifyContent="flex-end" gap={1}>
            <Button variant="secondary" onClick={onClose}>
              {t(labels.cancel)}
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {t(labels.apply)}
            </Button>
          </Stack>
        </Stack>
      </div>
    </div>
  );
}
