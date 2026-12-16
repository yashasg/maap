import {
  Badge,
  Banner,
  Box,
  Button,
  Combobox,
  EmptyState,
  FilterPill,
  RadioButtonGroup,
  Spinner,
  Stack,
  Text,
  Tooltip,
} from '@grafana/ui';
import { useTheme } from '@umami/react-zen';
import { useState } from 'react';
import { MaapGrafanaProvider } from '@/components/grafana/MaapGrafanaProvider';
import { overviewColors } from '@/lib/app-settings';

const platforms = ['All platforms', 'iOS', 'Web'].map(value => ({ value, label: value }));
const states = ['Ready', 'Loading', 'Empty', 'Error'].map(value => ({ value, label: value }));

export default function Gallery() {
  const [theme, setTheme] = useState(() => useTheme.getState().theme);
  const colors = overviewColors(theme === 'dark');
  const [platform, setPlatform] = useState(platforms[0].value);
  const [compare, setCompare] = useState(false);
  const [status, setStatus] = useState('Ready');
  const reset = () => {
    setPlatform(platforms[0].value);
    setCompare(false);
    setStatus('Ready');
  };

  return (
    <MaapGrafanaProvider preview={theme}>
      <main
        style={{
          background: colors.canvas,
          color: colors.text,
          colorScheme: theme,
          minHeight: '100dvh',
          padding: 'clamp(16px, 5vw, 48px) max(5vw, (100% - 704px) / 2)',
        }}
      >
        <div id="grafana-portal-container" />
        <Stack direction="column" gap={4}>
          <Stack justifyContent="space-between" alignItems="center" wrap="wrap">
            <Text element="h1" weight="bold">
              Grafana UI in Maap
            </Text>
            <RadioButtonGroup<typeof theme>
              aria-label="Theme"
              value={theme}
              options={[
                { label: 'Light', value: 'light' },
                { label: 'Dark', value: 'dark' },
              ]}
              onChange={setTheme}
            />
          </Stack>
          <Stack direction="column" gap={1}>
            <Text element="h2" variant="h4" weight="bold">
              Filters
            </Text>
            <Stack alignItems="center" wrap="wrap">
              <Combobox
                aria-label="Platform"
                width={22}
                value={platform}
                options={platforms}
                onChange={option => setPlatform(option.value)}
              />
              <FilterPill label="Compare" selected={compare} onClick={() => setCompare(!compare)} />
              <Tooltip content="Restore all platforms and turn off comparison">
                <Button
                  variant="secondary"
                  icon="history"
                  onClick={reset}
                  disabled={platform === platforms[0].value && !compare && status === 'Ready'}
                >
                  Reset
                </Button>
              </Tooltip>
            </Stack>
          </Stack>
          <Stack direction="column" gap={1}>
            <Text element="h2" variant="h4" weight="bold">
              Report states
            </Text>
            <RadioButtonGroup
              aria-label="Report state"
              fullWidth
              options={states}
              value={status}
              onChange={setStatus}
            />
            <Box backgroundColor="primary" borderRadius="lg" padding={2}>
              {status === 'Ready' && (
                <Stack alignItems="center" wrap="wrap" role="status">
                  <Badge color="brand" text={platform} />
                  <Text>{compare ? 'Last 7 days vs. previous 7 days' : 'Last 7 days'}</Text>
                </Stack>
              )}
              {status === 'Loading' && (
                <Stack alignItems="center" role="status">
                  <Spinner /> Loading report
                </Stack>
              )}
              {status === 'Empty' && (
                <EmptyState
                  variant="not-found"
                  hideImage
                  message="No activity for these filters"
                  button={<Button onClick={reset}>Clear filters</Button>}
                />
              )}
              {status === 'Error' && (
                <Banner
                  variant="error"
                  title="Could not load report"
                  action={<Button onClick={() => setStatus('Ready')}>Retry</Button>}
                />
              )}
            </Box>
          </Stack>
        </Stack>
      </main>
    </MaapGrafanaProvider>
  );
}
