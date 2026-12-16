import { Box, Grid, Stack, Text, useTheme2 } from '@grafana/ui';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useFunnelQuery, useMessages, useNavigation, useOperatorLabels } from '@/components/hooks';
import { File, User } from '@/components/icons';
import { SavedDefinitionEditButton } from '@/components/input/SavedDefinitionEditButton';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { Lightning } from '@/components/svg';
import { formatLongNumber } from '@/lib/format';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { FunnelEditForm } from './FunnelEditForm';

interface FunnelProps {
  id: string;
  name: string;
  type: string;
  parameters: Record<string, any>;
  websiteId: string;
  allowEdit?: boolean;
}

export function Funnel({ id, name, type, parameters, websiteId, allowEdit = true }: FunnelProps) {
  const { t, labels } = useMessages();
  const theme = useTheme2();
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');
  const { data, error, isLoading } = useFunnelQuery({
    websiteId,
    id,
    ...parameters,
  });

  const operatorLabels = useOperatorLabels();

  return (
    <Grid gap={1.5}>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 12 }}>
        <Text variant="h4" weight="bold">
          {name}
        </Text>
        {allowEdit && !isSharePage && (
          <SavedDefinitionEditButton
            websiteId={websiteId}
            id={id}
            name={name}
            type={type}
            title={t(labels.funnel)}
            width="700px"
            height="600px"
          >
            {({ close }) => <FunnelEditForm id={id} websiteId={websiteId} onClose={close} />}
          </SavedDefinitionEditButton>
        )}
      </div>
      <LoadingPanel data={data} isLoading={isLoading} error={error}>
        {data?.map(
          (
            { type, value, filters, visitors, previous, dropped, dropoff, remaining }: FunnelResult,
            index: number,
          ) => {
            const isPage = type === 'path';
            return (
              <div
                key={index}
                style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: 24 }}
              >
                <Box
                  display="flex"
                  direction="column"
                  gap={0}
                  alignItems="center"
                  position="relative"
                >
                  <div
                    style={{
                      display: 'flex',
                      width: '40px',
                      height: '40px',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: theme.colors.background.secondary,
                      borderRadius: theme.shape.radius.circle,
                      zIndex: 1,
                    }}
                  >
                    <Text weight="bold" variant="body">
                      {index + 1}
                    </Text>
                  </div>
                  {index > 0 && (
                    <div
                      style={{
                        position: 'absolute',
                        width: 2,
                        height: 120,
                        top: '-100%',
                        backgroundColor: theme.colors.background.secondary,
                      }}
                    />
                  )}
                </Box>
                <Stack direction="column" gap={1.5} minWidth={0}>
                  <Stack gap={1.5} alignItems="center" justifyContent="space-between">
                    <Text color="secondary">
                      {t(isPage ? labels.viewedPage : labels.triggeredEvent)}
                    </Text>
                    <Text color="secondary">{t(labels.conversionRate)}</Text>
                  </Stack>
                  <Stack gap={1.5} alignItems="center" justifyContent="space-between" wrap>
                    <Stack direction="column" gap={0.5} minWidth={0}>
                      <Stack gap={1.5} alignItems="center">
                        {isPage ? (
                          <File size={16} aria-hidden />
                        ) : (
                          <Lightning width={16} height={16} aria-hidden />
                        )}
                        <span style={{ overflowWrap: 'anywhere' }}>{value}</span>
                      </Stack>
                      {filters?.map((f, i) => (
                        <div
                          key={i}
                          style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 4,
                            paddingInlineStart: 28,
                            overflowWrap: 'anywhere',
                          }}
                        >
                          <Text color="secondary">{f.property}</Text>
                          <span style={{ textTransform: 'lowercase' }}>
                            <Text color="secondary">
                              {operatorLabels[f.operator] ?? f.operator}
                            </Text>
                          </span>
                          <Text color="secondary">{f.value}</Text>
                        </div>
                      ))}
                    </Stack>
                    <Stack gap={1.5} alignItems="center">
                      {index > 0 && (
                        <ChangeLabel value={-dropped} title={`${-Math.round(dropoff * 100)}%`}>
                          {formatLongNumber(dropped)}
                        </ChangeLabel>
                      )}
                      <User size={16} aria-hidden />
                      <span style={{ textTransform: 'lowercase' }} title={visitors.toString()}>
                        {`${formatLongNumber(visitors)} ${t(labels.visitors)}`}
                      </span>
                    </Stack>
                  </Stack>
                  <Stack gap={3} alignItems="center">
                    <progress
                      value={visitors || 0}
                      aria-label={t(labels.conversionRate)}
                      max={previous || 1}
                      style={{ width: '100%', minWidth: 0 }}
                    />
                    <Stack gap={0} minWidth="90px" justifyContent="end">
                      <Text weight="bold" variant="h2">
                        {Math.round(remaining * 100)}%
                      </Text>
                    </Stack>
                  </Stack>
                </Stack>
              </div>
            );
          },
        )}
      </LoadingPanel>
    </Grid>
  );
}
