import { Stack, Text, TextArea } from '@grafana/ui';
import { CopyButton } from '@/components/common/CopyButton';
import { useConfig, useMessages } from '@/components/hooks';

const SCRIPT_NAME = 'script.js';

export function WebsiteTrackingCode({
  websiteId,
  hostUrl,
  showHeader = true,
}: {
  websiteId: string;
  hostUrl?: string;
  showHeader?: boolean;
}) {
  const { t, messages, labels } = useMessages();
  const config = useConfig();

  const trackerScriptName =
    config?.trackerScriptName?.split(',')?.map((n: string) => n.trim())?.[0] || SCRIPT_NAME;

  const getUrl = (scriptName: string) => {
    if (config?.cloudMode) {
      return `${process.env.cloudUrl}/${scriptName}`;
    }

    return `${hostUrl || window?.location?.origin || ''}${
      process.env.basePath || ''
    }/${scriptName}`;
  };

  const url = trackerScriptName?.startsWith('http') ? trackerScriptName : getUrl(trackerScriptName);

  const code = `<script defer src="${url}" data-website-id="${websiteId}"></script>`;

  return (
    <Stack direction="column" gap={1.5}>
      {showHeader && <Text weight="medium">{t(labels.trackingCode)}</Text>}
      <Text color="secondary">{t(messages.trackingCode)}</Text>
      <Stack alignItems="start">
        <TextArea
          aria-label={t(labels.trackingCode)}
          value={code}
          readOnly
          style={{ resize: 'none', minHeight: 100, fontFamily: '"Roboto Mono", monospace' }}
        />
        <CopyButton value={code} label={t(labels.copy)} />
      </Stack>
    </Stack>
  );
}
