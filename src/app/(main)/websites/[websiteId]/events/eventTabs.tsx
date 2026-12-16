import { clientComponent } from '@/app/clientComponent';
import { PageLoading } from '@/app/PageLoading';
import { getItem } from '@/lib/storage';

export const EVENTS_TAB_KEY = 'umami.events.tab';

export function getEventsTab(): 'activity' | keyof typeof eventTabs {
  const tab = getItem(EVENTS_TAB_KEY);
  return tab === 'activity' || tab === 'properties' ? tab : 'chart';
}

export const eventTabs = {
  chart: clientComponent(
    async () => (await import('@/components/charts/BarChart')).BarChart,
    <div style={{ position: 'relative', minHeight: 448 }}>
      <PageLoading />
    </div>,
  ),
  properties: clientComponent(
    async () => (await import('./EventProperties')).EventProperties,
    <div style={{ position: 'relative', minHeight: 300 }}>
      <PageLoading />
    </div>,
  ),
};
