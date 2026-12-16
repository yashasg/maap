import { Button, Stack } from '@grafana/ui';
import { Empty } from '@/components/common/Empty';
import { IconLabel } from '@/components/common/IconLabel';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useWebsiteSegmentsQuery } from '@/components/hooks';
import { ChartPie, UserPlus } from '@/components/icons';

export interface SegmentFiltersProps {
  websiteId?: string;
  segmentId?: string;
  type?: string;
  onChange?: (id: string, type: string) => void;
}

export function SegmentFilters({
  websiteId,
  segmentId,
  type = 'segment',
  onChange,
}: SegmentFiltersProps) {
  const { data, isLoading, isFetching } = useWebsiteSegmentsQuery(websiteId, { type });

  const handleChange = (id: string) => {
    onChange?.(id, type);
  };

  return (
    <LoadingPanel data={data} isLoading={isLoading} isFetching={isFetching} overflowY="auto">
      {data?.data?.length === 0 && <Empty />}
      <Stack direction="column" gap={0.5}>
        {data?.data?.map(item => {
          const selected = item.id === segmentId;

          return (
            <Button
              key={item.id}
              variant={selected ? 'primary' : 'secondary'}
              fill={selected ? 'solid' : 'text'}
              fullWidth
              aria-pressed={selected}
              style={{ justifyContent: 'flex-start' }}
              onClick={() => handleChange(item.id)}
            >
              <IconLabel icon={type === 'segment' ? <ChartPie /> : <UserPlus />}>
                {item.name}
              </IconLabel>
            </Button>
          );
        })}
      </Stack>
    </LoadingPanel>
  );
}
