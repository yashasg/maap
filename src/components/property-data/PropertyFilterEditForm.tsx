'use client';
import { Button, Stack } from '@grafana/ui';
import { useState } from 'react';
import { useMessages, useMobile } from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import type { PropertyFilter } from '@/lib/types';
import { PropertyFilters } from './PropertyFilters';

export function PropertyFilterEditForm({
  source,
  websiteId,
  eventName,
  fields: providedFields,
  value,
  onApply,
  onClose,
}: {
  source: PropertyDataSource;
  websiteId: string;
  eventName?: string;
  fields?: Array<{ propertyName: string; dataType: number }>;
  value: PropertyFilter[];
  onApply: (filters: PropertyFilter[]) => void;
  onClose: () => void;
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const [filters, setFilters] = useState<PropertyFilter[]>(value);

  return (
    <Stack direction="column" width={isMobile ? 'auto' : '800px'} gap={3}>
      <Stack direction="column" minHeight="400px">
        <PropertyFilters
          source={source}
          websiteId={websiteId}
          eventName={eventName}
          fields={providedFields}
          value={filters}
          onChange={setFilters}
        />
      </Stack>
      <Stack alignItems="center" justifyContent="space-between">
        <Button variant="secondary" onClick={() => setFilters([])}>
          {t(labels.reset)}
        </Button>
        <Stack>
          <Button variant="secondary" onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              onApply(filters);
              onClose();
            }}
          >
            {t(labels.apply)}
          </Button>
        </Stack>
      </Stack>
    </Stack>
  );
}
