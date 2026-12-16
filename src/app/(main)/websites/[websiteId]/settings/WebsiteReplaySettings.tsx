import {
  Button,
  Combobox,
  Field,
  InlineSwitch,
  Input,
  Slider,
  Stack,
  Text,
  TextArea,
} from '@grafana/ui';
import { useEffect, useState } from 'react';
import { PageLoading } from '@/app/PageLoading';
import { CopyButton } from '@/components/common/CopyButton';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { useMessages, useSubscription, useUpdateQuery, useWebsite } from '@/components/hooks';
import { Video } from '@/components/icons';
import { getRecorderConfig, type RecorderConfig } from '@/lib/recorder';

const RECORDER_NAME = 'recorder.js';

export function WebsiteReplaySettings({ websiteId }: { websiteId: string }) {
  const website = useWebsite();
  const { t, labels, messages } = useMessages();
  const { hasFeature, cloudMode, isLoading } = useSubscription(website?.teamId);
  const { mutateAsync, touch, toast, isPending } = useUpdateQuery(`/websites/${websiteId}`);
  const config = getRecorderConfig(website?.replayConfig);

  const [replayEnabled, setReplayEnabled] = useState(config.replayEnabled === true);
  const [heatmapEnabled, setHeatmapEnabled] = useState(config.heatmapEnabled === true);
  const [sampleRate, setSampleRate] = useState(config.sampleRate ?? 0.15);
  const [heatmapSampleRate, setHeatmapSampleRate] = useState(config.heatmapSampleRate ?? 0.15);
  const [maskLevel, setMaskLevel] = useState(config.maskLevel ?? 'moderate');
  const [maxDuration, setMaxDuration] = useState(String(config.maxDuration ?? 300000));
  const [blockSelector, setBlockSelector] = useState(config.blockSelector ?? '');

  useEffect(() => {
    setReplayEnabled(config.replayEnabled === true);
    setHeatmapEnabled(config.heatmapEnabled === true);
    setSampleRate(config.sampleRate ?? 0.15);
    setHeatmapSampleRate(config.heatmapSampleRate ?? 0.15);
    setMaskLevel(config.maskLevel ?? 'moderate');
    setMaxDuration(String(config.maxDuration ?? 300000));
    setBlockSelector(config.blockSelector ?? '');
  }, [
    config.blockSelector,
    config.heatmapEnabled,
    config.heatmapSampleRate,
    config.maskLevel,
    config.maxDuration,
    config.replayEnabled,
    config.sampleRate,
  ]);

  const recorderUrl = cloudMode
    ? `${process.env.cloudUrl}/${RECORDER_NAME}`
    : `${window?.location?.origin || ''}${process.env.basePath || ''}/${RECORDER_NAME}`;

  const recorderCode = `<script defer src="${recorderUrl}" data-website-id="${websiteId}"></script>`;
  const sectionLabel = `${t(labels.replays)} & ${t(labels.heatmaps)}`;

  const saveRecorderConfig = async (nextConfig: RecorderConfig, rollback?: () => void) => {
    try {
      await mutateAsync(
        {
          replayConfig: nextConfig,
        },
        {
          onSuccess: async () => {
            toast(t(messages.saved));
            touch('websites');
            touch(`website:${websiteId}`);
          },
        },
      );
    } catch {
      rollback?.();
    }
  };

  const getNextConfig = (overrides: Partial<RecorderConfig> = {}): RecorderConfig => ({
    ...config,
    replayEnabled,
    heatmapEnabled,
    sampleRate,
    heatmapSampleRate,
    maskLevel,
    maxDuration: parseInt(maxDuration, 10) || 300000,
    blockSelector,
    ...overrides,
  });

  const handleReplayToggle = async (value: boolean) => {
    const previous = replayEnabled;

    setReplayEnabled(value);
    await saveRecorderConfig(getNextConfig({ replayEnabled: value }), () =>
      setReplayEnabled(previous),
    );
  };

  const handleHeatmapToggle = async (value: boolean) => {
    const previous = heatmapEnabled;

    setHeatmapEnabled(value);
    await saveRecorderConfig(getNextConfig({ heatmapEnabled: value }), () =>
      setHeatmapEnabled(previous),
    );
  };

  const handleSave = async () => {
    await saveRecorderConfig(getNextConfig());
  };

  if (isLoading) {
    return <PageLoading />;
  }

  if (cloudMode && !hasFeature('replays')) {
    return (
      <Stack direction="column" gap={2}>
        <Text weight="medium">{sectionLabel}</Text>
        <EmptyPlaceholder
          icon={<Video />}
          title={t(messages.upgradeRequired, { plan: 'Business' })}
          description="Watch real user sessions and build heatmaps from real visitor behavior."
        >
          <Button
            variant="primary"
            onClick={() => window.open(`${process.env.cloudUrl}/settings/billing`, '_blank')}
          >
            {t(labels.upgrade)}
          </Button>
        </EmptyPlaceholder>
      </Stack>
    );
  }

  return (
    <Stack direction="column" gap={2}>
      <Text weight="medium">{sectionLabel}</Text>
      <InlineSwitch
        showLabel
        transparent
        label={t(labels.replays)}
        aria-label={t(labels.replays)}
        value={replayEnabled}
        onChange={e => handleReplayToggle(e.currentTarget.checked)}
        disabled={isPending}
      />
      <InlineSwitch
        showLabel
        transparent
        label={t(labels.heatmaps)}
        aria-label={t(labels.heatmaps)}
        value={heatmapEnabled}
        onChange={e => handleHeatmapToggle(e.currentTarget.checked)}
        disabled={isPending}
      />
      {(replayEnabled || heatmapEnabled) && (
        <>
          <Text weight="medium">{t(labels.recorderCode)}</Text>
          <Text color="secondary">{t(messages.trackingCode)}</Text>
          <Stack alignItems="start">
            <TextArea
              aria-label={t(labels.recorderCode)}
              value={recorderCode}
              readOnly
              style={{ resize: 'none', minHeight: 100, fontFamily: '"Roboto Mono", monospace' }}
            />
            <CopyButton value={recorderCode} label={t(labels.copy)} />
          </Stack>
          {heatmapEnabled && (
            <Field
              label={`Heatmap ${t(labels.sampleRate).toLowerCase()}`}
              style={{ maxWidth: '360px' }}
              noMargin
            >
              <Slider
                ariaLabelForHandle={`Heatmap ${t(labels.sampleRate).toLowerCase()}`}
                min={0.05}
                max={1}
                step={0.05}
                value={heatmapSampleRate}
                onChange={setHeatmapSampleRate}
              />
            </Field>
          )}
          {replayEnabled && (
            <>
              <Field
                label={`Replay ${t(labels.sampleRate).toLowerCase()}`}
                style={{ maxWidth: '360px' }}
                noMargin
              >
                <Slider
                  ariaLabelForHandle={`Replay ${t(labels.sampleRate).toLowerCase()}`}
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={sampleRate}
                  onChange={setSampleRate}
                />
              </Field>
              <Field label={t(labels.maskLevel)} style={{ maxWidth: 360 }} noMargin>
                <Combobox<typeof maskLevel>
                  value={maskLevel}
                  onChange={({ value }) => setMaskLevel(value)}
                  options={[
                    { value: 'strict', label: 'strict' },
                    { value: 'moderate', label: 'moderate' },
                  ]}
                />
              </Field>
              <Field label={t(labels.maxDuration)} style={{ maxWidth: 360 }} noMargin>
                <Combobox
                  value={maxDuration}
                  onChange={({ value }) => setMaxDuration(value)}
                  options={[5, 10, 15, 20].map(minutes => ({
                    value: String(minutes * 60000),
                    label: `${minutes} minutes`,
                  }))}
                />
              </Field>
              <Field label={t(labels.blockSelector)} noMargin>
                <Input
                  value={blockSelector}
                  onChange={e => setBlockSelector(e.currentTarget.value)}
                />
              </Field>
            </>
          )}
          <Stack>
            <Button variant="primary" onClick={handleSave} disabled={isPending}>
              {t(labels.save)}
            </Button>
          </Stack>
        </>
      )}
    </Stack>
  );
}
