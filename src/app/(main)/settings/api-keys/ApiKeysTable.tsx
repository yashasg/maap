import { DateDistance } from '@/components/common/DateDistance';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { type RecordColumn, RecordsTable } from '@/components/common/RecordsTable';
import { type ApiKeyData, useApiKeysQuery, useMessages } from '@/components/hooks';
import { KeyRound } from '@/components/icons';
import { ApiKeyDeleteButton } from './ApiKeyDeleteButton';

export function ApiKeysTable() {
  const { t, labels, messages } = useMessages();
  const { data, isLoading, error } = useApiKeysQuery();

  const columns: RecordColumn<ApiKeyData>[] = [
    { id: 'name', label: t(labels.name), render: row => row.name },
    {
      id: 'keyPrefix',
      label: t(labels.apiKey),
      render: (row: ApiKeyData) => <code>{row.keyPrefix}…</code>,
    },
    {
      id: 'createdAt',
      label: t(labels.created),
      render: (row: ApiKeyData) => <DateDistance date={new Date(row.createdAt)} />,
    },
    {
      id: 'lastUsedAt',
      label: t(labels.lastUsed),
      render: (row: ApiKeyData) =>
        row.lastUsedAt ? (
          <DateDistance date={new Date(row.lastUsedAt)} />
        ) : (
          <span>{t(labels.never)}</span>
        ),
    },
    {
      id: 'action',
      label: ' ',
      align: 'end',
      width: '48px',
      render: (row: ApiKeyData) => <ApiKeyDeleteButton keyId={row.id} name={row.name} />,
    },
  ];

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      isEmpty={!data?.length}
      renderEmpty={() => (
        <EmptyPlaceholder icon={<KeyRound />} description={t(messages.noApiKeys)} />
      )}
    >
      <RecordsTable data={data ?? []} columns={columns} getRowId={row => row.id} />
    </LoadingPanel>
  );
}
