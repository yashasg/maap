import type { ComponentType } from 'react';
import { TextBlock } from '@/app/(main)/boards/TextBlock';
import { AppReportPanel } from '@/app/(main)/boards/widgets/AppReportPanel';
import { EventPropertyBreakdown } from '@/app/(main)/boards/widgets/EventPropertyBreakdown';
import { EventStatCard } from '@/app/(main)/boards/widgets/EventStatCard';
import { NumericPropertyStats } from '@/app/(main)/boards/widgets/NumericPropertyStats';
import { BoardRealtimeActiveUsers } from '@/app/(main)/websites/[websiteId]/realtime/BoardRealtimeActiveUsers';
import { clientComponent } from '@/app/clientComponent';
import {
  Activity,
  Calendar,
  ChartColumnBig,
  ChartPie,
  FileText,
  GitBranch,
  Globe,
  PanelTop,
  Sheet,
  Target,
  Users,
} from '@/components/icons';
import { CURRENCIES, DEFAULT_CURRENCY } from '@/lib/constants';

function widget<P extends object>(load: () => Promise<ComponentType<P>>) {
  return clientComponent(load, <progress aria-label="Loading widget" />);
}

export interface ConfigField {
  name: string;
  label: string;
  type:
    | 'select'
    | 'number'
    | 'text'
    | 'textarea'
    | 'report'
    | 'eventName'
    | 'eventNames'
    | 'propertyName'
    | 'eventFilters';
  options?: { label: string; value: string }[];
  optionsByEntityType?: Record<string, { label: string; value: string }[]>;
  defaultValue?: any;
  reportType?: string;
  required?: boolean;
  eventField?: string;
  when?: (values: Record<string, any>) => boolean;
  placeholder?: string;
}

export interface ComponentDefinition {
  type: string;
  name: string;
  description: string;
  category: string;
  group?: string;
  icon: ComponentType<any>;
  component: ComponentType<any>;
  componentByEntityType?: Record<string, ComponentType<any>>;
  defaultProps?: Record<string, any>;
  configFields?: ConfigField[];
  requiresWebsite?: boolean;
}

export const CATEGORIES = [
  { key: 'overview', name: 'Overview' },
  { key: 'tables', name: 'Tables' },
  { key: 'visualization', name: 'Visualization' },
  { key: 'content', name: 'Content' },
] as const;

const METRIC_TYPES = [
  { label: 'Path', value: 'path' },
  { label: 'URL', value: 'fullPath' },
  { label: 'Entry page', value: 'entry' },
  { label: 'Exit page', value: 'exit' },
  { label: 'Title', value: 'title' },
  { label: 'Query', value: 'query' },
  { label: 'Referrer', value: 'referrer' },
  { label: 'Channel', value: 'channel' },
  { label: 'Country', value: 'country' },
  { label: 'Region', value: 'region' },
  { label: 'City', value: 'city' },
  { label: 'Browser', value: 'browser' },
  { label: 'OS', value: 'os' },
  { label: 'Device', value: 'device' },
  { label: 'Language', value: 'language' },
  { label: 'Screen', value: 'screen' },
  { label: 'UTM Source', value: 'utmSource' },
  { label: 'UTM Medium', value: 'utmMedium' },
  { label: 'UTM Campaign', value: 'utmCampaign' },
  { label: 'UTM Content', value: 'utmContent' },
  { label: 'UTM Term', value: 'utmTerm' },
  { label: 'Event', value: 'event' },
  { label: 'Hostname', value: 'hostname' },
];

const PIXEL_LINK_METRIC_TYPES = METRIC_TYPES.filter(({ value }) =>
  ['referrer', 'channel', 'browser', 'os', 'device', 'country', 'region', 'city'].includes(value),
);

const LIMIT_OPTIONS = [
  { label: '5', value: '5' },
  { label: '10', value: '10' },
  { label: '20', value: '20' },
];

const UTM_PARAM_OPTIONS = [
  { label: 'Source', value: 'utm_source' },
  { label: 'Medium', value: 'utm_medium' },
  { label: 'Campaign', value: 'utm_campaign' },
  { label: 'Content', value: 'utm_content' },
  { label: 'Term', value: 'utm_term' },
];

const REVENUE_METRIC_TYPE_OPTIONS = [
  { label: 'Referrers', value: 'referrer' },
  { label: 'Channels', value: 'channel' },
  { label: 'Countries', value: 'country' },
  { label: 'Regions', value: 'region' },
];

const CURRENCY_OPTIONS = CURRENCIES.map(({ id, name }) => ({
  label: `${id} - ${name}`,
  value: id,
}));

const PixelMetricsBar = widget(
  async () => (await import('../pixels/[pixelId]/PixelMetricsBar')).PixelMetricsBar,
);
const LinkMetricsBar = widget(
  async () => (await import('../links/[linkId]/LinkMetricsBar')).LinkMetricsBar,
);

const PixelMetricsBarAdapter = ({ websiteId }: { websiteId?: string }) =>
  websiteId ? <PixelMetricsBar pixelId={websiteId} /> : null;

const LinkMetricsBarAdapter = ({ websiteId }: { websiteId?: string }) =>
  websiteId ? <LinkMetricsBar linkId={websiteId} /> : null;

const componentDefinitions: ComponentDefinition[] = [
  // Overview
  {
    type: 'WebsiteMetricsBar',
    name: 'Metrics bar',
    description: 'Key metrics: views, visitors, bounces, time on site',
    category: 'overview',
    group: 'Traffic',
    icon: PanelTop,
    component: widget(
      async () => (await import('../websites/[websiteId]/WebsiteMetricsBar')).WebsiteMetricsBar,
    ),
    componentByEntityType: {
      pixel: PixelMetricsBarAdapter,
      link: LinkMetricsBarAdapter,
    },
  },
  {
    type: 'EventsMetricsBar',
    name: 'Event metrics bar',
    description: 'Key metrics: visitors, visits, events, unique events',
    category: 'overview',
    group: 'Events',
    icon: PanelTop,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/events/EventsMetricsBar')).EventsMetricsBar,
    ),
  },
  {
    type: 'Goal',
    name: 'Goal',
    description: 'Conversion progress for a saved goal',
    category: 'overview',
    group: 'Behavior',
    icon: Target,
    component: widget(
      async () => (await import('../websites/[websiteId]/(reports)/goals/BoardGoal')).BoardGoal,
    ),
    configFields: [
      {
        name: 'reportId',
        label: 'Saved goal',
        type: 'report',
        reportType: 'goal',
        required: true,
      },
    ],
  },
  {
    type: 'Funnel',
    name: 'Funnel',
    description: 'Step conversion for a saved funnel',
    category: 'overview',
    group: 'Behavior',
    icon: GitBranch,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/(reports)/funnels/BoardFunnel')).BoardFunnel,
    ),
    configFields: [
      {
        name: 'reportId',
        label: 'Saved funnel',
        type: 'report',
        reportType: 'funnel',
        required: true,
      },
    ],
  },
  {
    type: 'WebsiteChart',
    name: 'Visitors chart',
    description: 'Page views and visitors over time',
    category: 'overview',
    group: 'Traffic',
    icon: ChartColumnBig,
    component: widget(
      async () => (await import('../websites/[websiteId]/WebsiteChart')).WebsiteChart,
    ),
  },
  {
    type: 'UTM',
    name: 'UTM',
    description: 'List and pie chart for one UTM parameter',
    category: 'visualization',
    group: 'Growth',
    icon: ChartPie,
    component: widget(
      async () => (await import('../websites/[websiteId]/(reports)/utm/BoardUTM')).BoardUTM,
    ),
    defaultProps: { param: 'utm_source', limit: 10 },
    configFields: [
      {
        name: 'param',
        label: 'UTM param',
        type: 'select',
        options: UTM_PARAM_OPTIONS,
        defaultValue: 'utm_source',
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'select',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },
  {
    type: 'RealtimeHeader',
    name: 'Realtime metrics bar',
    description: 'Live views, visitors, events, and countries',
    category: 'overview',
    group: 'Realtime',
    icon: PanelTop,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/realtime/BoardRealtimeMetricsBar'))
          .BoardRealtimeMetricsBar,
    ),
  },
  {
    type: 'RealtimeChart',
    name: 'Realtime chart',
    description: 'Live visitors and page views by minute',
    category: 'visualization',
    group: 'Realtime',
    icon: Activity,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/realtime/BoardRealtimeChart')).BoardRealtimeChart,
    ),
  },
  {
    type: 'RealtimeActiveUsers',
    name: 'Active users',
    description: 'Current visitors online',
    category: 'overview',
    group: 'Realtime',
    icon: Users,
    component: BoardRealtimeActiveUsers,
  },
  {
    type: 'RevenueMetricsBar',
    name: 'Revenue metrics bar',
    description: 'Revenue summary: total, AOV, ARPU, orders, and customers',
    category: 'overview',
    group: 'Revenue',
    icon: PanelTop,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/(reports)/revenue/BoardRevenueMetricsBar'))
          .BoardRevenueMetricsBar,
    ),
    defaultProps: { currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },
  {
    type: 'RevenueChart',
    name: 'Revenue chart',
    description: 'Revenue over time',
    category: 'visualization',
    group: 'Revenue',
    icon: ChartColumnBig,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/(reports)/revenue/BoardRevenueChart'))
          .BoardRevenueChart,
    ),
    defaultProps: { currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },
  {
    type: 'RevenueMetricsTable',
    name: 'Revenue metrics table',
    description: 'Revenue breakdown by source or location',
    category: 'tables',
    group: 'Revenue',
    icon: Sheet,
    component: widget(
      async () =>
        (await import('../websites/[websiteId]/(reports)/revenue/BoardRevenueMetricsTable'))
          .BoardRevenueMetricsTable,
    ),
    defaultProps: { type: 'referrer', currency: DEFAULT_CURRENCY },
    configFields: [
      {
        name: 'type',
        label: 'Metric type',
        type: 'select',
        options: REVENUE_METRIC_TYPE_OPTIONS,
        defaultValue: 'referrer',
      },
      {
        name: 'currency',
        label: 'Currency',
        type: 'select',
        options: CURRENCY_OPTIONS,
        defaultValue: DEFAULT_CURRENCY,
      },
    ],
  },

  {
    type: 'MetricsTable',
    name: 'Metrics table',
    description: 'Table of metrics by dimension',
    category: 'tables',
    group: 'Traffic',
    icon: Sheet,
    component: widget(async () => (await import('@/components/metrics/MetricsTable')).MetricsTable),
    defaultProps: { type: 'path', limit: 10 },
    configFields: [
      {
        name: 'type',
        label: 'Metric type',
        type: 'select',
        options: METRIC_TYPES,
        optionsByEntityType: {
          pixel: PIXEL_LINK_METRIC_TYPES,
          link: PIXEL_LINK_METRIC_TYPES,
        },
        defaultValue: 'path',
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'select',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },

  // Visualization
  {
    type: 'WorldMap',
    name: 'World map',
    description: 'Geographic distribution of visitors',
    category: 'visualization',
    group: 'Traffic',
    icon: Globe,
    component: widget(async () => (await import('@/components/metrics/WorldMap')).WorldMap),
  },
  {
    type: 'WeeklyTraffic',
    name: 'Weekly traffic',
    description: 'Traffic heatmap by day and hour',
    category: 'visualization',
    group: 'Traffic',
    icon: Calendar,
    component: widget(
      async () => (await import('@/components/metrics/WeeklyTraffic')).WeeklyTraffic,
    ),
  },
  {
    type: 'EventsChart',
    name: 'Events chart',
    description: 'Custom events over time',
    category: 'visualization',
    group: 'Events',
    icon: ChartPie,
    component: widget(async () => (await import('@/components/metrics/EventsChart')).EventsChart),
    defaultProps: { limit: 10 },
    configFields: [
      {
        name: 'eventNames',
        label: 'Event names',
        type: 'eventNames',
        placeholder: 'signup, purchase',
      },
      {
        name: 'filters',
        label: 'Property filters',
        type: 'eventFilters',
        eventField: 'eventNames',
        defaultValue: [],
      },
      {
        name: 'groupByProperty',
        label: 'Group by property',
        type: 'propertyName',
        eventField: 'eventNames',
        placeholder: 'Property name',
      },
      {
        name: 'limit',
        label: 'Max series',
        type: 'select',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },
  {
    type: 'EventPropertyBreakdown',
    name: 'Event property breakdown',
    description: 'Rank values for one event property',
    category: 'tables',
    group: 'Events',
    icon: Sheet,
    component: EventPropertyBreakdown,
    defaultProps: { display: 'table', limit: 10 },
    configFields: [
      {
        name: 'eventName',
        label: 'Event name',
        type: 'eventName',
        required: true,
        placeholder: 'Choose an event',
      },
      {
        name: 'propertyName',
        label: 'Property',
        type: 'propertyName',
        eventField: 'eventName',
        required: true,
        placeholder: 'Choose a property',
      },
      {
        name: 'filters',
        label: 'Property filters',
        type: 'eventFilters',
        eventField: 'eventName',
        defaultValue: [],
      },
      {
        name: 'display',
        label: 'Display',
        type: 'select',
        options: [
          { label: 'Table', value: 'table' },
          { label: 'Bar', value: 'bar' },
          { label: 'Donut', value: 'donut' },
        ],
        defaultValue: 'table',
      },
      {
        name: 'limit',
        label: 'Max categories',
        type: 'select',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
      },
    ],
  },
  {
    type: 'EventStatCard',
    name: 'Event statistic',
    description: 'Event occurrence count or ratio',
    category: 'overview',
    group: 'Events',
    icon: PanelTop,
    component: EventStatCard,
    defaultProps: { mode: 'count' },
    configFields: [
      {
        name: 'mode',
        label: 'Mode',
        type: 'select',
        options: [
          { label: 'Single count', value: 'count' },
          { label: 'Ratio', value: 'ratio' },
        ],
        defaultValue: 'count',
      },
      {
        name: 'eventName',
        label: 'Event name',
        type: 'eventName',
        placeholder: 'All events',
      },
      {
        name: 'filters',
        label: 'Property filters',
        type: 'eventFilters',
        eventField: 'eventName',
        defaultValue: [],
      },
      {
        name: 'numeratorLabel',
        label: 'Numerator label',
        type: 'text',
        placeholder: 'Completed',
        when: values => values.mode === 'ratio',
      },
      {
        name: 'denominatorEventName',
        label: 'Denominator event',
        type: 'eventName',
        required: true,
        placeholder: 'Choose an event',
        when: values => values.mode === 'ratio',
      },
      {
        name: 'denominatorFilters',
        label: 'Denominator filters',
        type: 'eventFilters',
        eventField: 'denominatorEventName',
        defaultValue: [],
        when: values => values.mode === 'ratio',
      },
      {
        name: 'denominatorLabel',
        label: 'Denominator label',
        type: 'text',
        placeholder: 'Started',
        when: values => values.mode === 'ratio',
      },
    ],
  },
  {
    type: 'NumericPropertyStats',
    name: 'Numeric property stats',
    description: 'Average, median, p95, and range for a numeric property',
    category: 'overview',
    group: 'Events',
    icon: ChartColumnBig,
    component: NumericPropertyStats,
    configFields: [
      {
        name: 'eventName',
        label: 'Event name',
        type: 'eventName',
        required: true,
        placeholder: 'Choose an event',
      },
      {
        name: 'propertyName',
        label: 'Property',
        type: 'propertyName',
        eventField: 'eventName',
        required: true,
        placeholder: 'Choose a numeric property',
      },
      {
        name: 'filters',
        label: 'Property filters',
        type: 'eventFilters',
        eventField: 'eventName',
        defaultValue: [],
      },
      {
        name: 'unit',
        label: 'Unit',
        type: 'text',
        placeholder: 'ms, MB',
      },
    ],
  },
  {
    type: 'AppReportPanel',
    name: 'App report',
    description: 'Versions, devices, accessibility, retention, and acquisition',
    category: 'visualization',
    group: 'App Reports',
    icon: ChartPie,
    component: AppReportPanel,
    defaultProps: { report: 'versions', dimension: 'appVersion', limit: 10 },
    configFields: [
      {
        name: 'report',
        label: 'Report',
        type: 'select',
        options: [
          { label: 'Versions & Builds', value: 'versions' },
          { label: 'Overview', value: 'overview' },
          { label: 'Devices', value: 'devices' },
          { label: 'Retention', value: 'retention' },
          { label: 'Event Types', value: 'event-types' },
          { label: 'Accessibility', value: 'accessibility' },
          { label: 'Acquisition', value: 'acquisition' },
        ],
        defaultValue: 'versions',
      },
      {
        name: 'dimension',
        label: 'Version dimension',
        type: 'select',
        options: [
          { label: 'App Version', value: 'appVersion' },
          { label: 'Build Number', value: 'buildNumber' },
          { label: 'SDK Version', value: 'sdkVersion' },
        ],
        defaultValue: 'appVersion',
        when: values => values.report === 'versions',
      },
      {
        name: 'deviceReportId',
        label: 'Device metric',
        type: 'select',
        options: [
          { label: 'Models', value: 'models' },
          { label: 'System Versions', value: 'systemVersions' },
          { label: 'Types', value: 'types' },
          { label: 'Platforms', value: 'platforms' },
          { label: 'Screen Widths', value: 'screenWidths' },
          { label: 'Screen Heights', value: 'screenHeights' },
          { label: 'Color Schemes', value: 'colorSchemes' },
          { label: 'Orientations', value: 'orientations' },
        ],
        defaultValue: 'models',
        when: values => values.report === 'devices',
      },
      {
        name: 'accessibilityReportId',
        label: 'Accessibility metric',
        type: 'select',
        options: [
          { label: 'Preferred Content Size', value: 'preferredContentSize' },
          { label: 'Bold Text', value: 'boldText' },
          { label: 'Reduce Motion', value: 'reduceMotion' },
          { label: 'Reduce Transparency', value: 'reduceTransparency' },
          { label: 'Darker System Colors', value: 'darkerSystemColors' },
          { label: 'Differentiate Without Color', value: 'differentiateWithoutColor' },
          { label: 'Inverted Colors', value: 'invertedColors' },
        ],
        defaultValue: 'preferredContentSize',
        when: values => values.report === 'accessibility',
      },
      {
        name: 'limit',
        label: 'Rows',
        type: 'select',
        options: LIMIT_OPTIONS,
        defaultValue: '10',
        when: values => values.report !== 'overview',
      },
    ],
  },

  // Content
  {
    type: 'TextBlock',
    name: 'Text',
    description: 'Free-form text content',
    category: 'content',
    group: 'Content',
    icon: FileText,
    component: TextBlock,
    requiresWebsite: false,
    defaultProps: { text: '' },
    configFields: [
      {
        name: 'text',
        label: 'Text',
        type: 'textarea',
        defaultValue: '',
      },
    ],
  },
];

const definitionMap = new Map(componentDefinitions.map(def => [def.type, def]));

export function getComponentDefinitions(): ComponentDefinition[] {
  return componentDefinitions;
}

export function getComponentDefinition(type: string): ComponentDefinition | undefined {
  return definitionMap.get(type);
}

export function getComponentsByCategory(category: string): ComponentDefinition[] {
  return componentDefinitions.filter(def => def.category === category);
}
