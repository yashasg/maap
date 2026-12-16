'use client';

import { Banner, LoadingBar, Stack, Text } from '@grafana/ui';
import { useEffect, useState } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import { useNavigation } from '@/components/hooks';
import { useWebsiteQuery } from '@/components/hooks/queries/useWebsiteQuery';
import { CheckCircle2 } from '@/components/icons';
import styles from './Screen.module.css';

const SWIFT_PACKAGE_URL = 'https://github.com/TelemetryDeck/SwiftSDK.git';
const SWIFT_VERSION = '2.14.2';

function getSelfHostedBase() {
  if (typeof window === 'undefined') {
    return '';
  }

  return `${window.location.origin}${process.env.basePath || ''}/`;
}

function swiftSetupCode(websiteId: string, ingestBase: string) {
  return `import Foundation
import TelemetryDeck

func startMaap() {
    let config = TelemetryDeck.Config(
        appID: "${websiteId}",
        baseURL: URL(string: "${ingestBase}")!
    )

    #if DEBUG
    config.testMode = true
    #endif

    TelemetryDeck.initialize(config: config)
}`;
}

export default function SetupScreen({ websiteId }: { websiteId: string }) {
  const [ingestBase, setIngestBase] = useState('');
  const websiteQuery = useWebsiteQuery(websiteId);
  const { renderUrl } = useNavigation();

  useEffect(() => {
    setIngestBase(getSelfHostedBase());
  }, []);

  if (websiteQuery.isLoading || !ingestBase) {
    return (
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          pointerEvents: 'none',
        }}
      >
        <div style={{ width: 120 }}>
          <LoadingBar width={120} ariaLabel="Loading" />
        </div>
      </div>
    );
  }

  if (websiteQuery.error) {
    return (
      <Banner variant="error" title="Setup details could not be loaded">
        Reload this page before configuring an SDK.
      </Banner>
    );
  }

  if (!websiteQuery.data) {
    return (
      <Banner variant="warning" title="App unavailable">
        This app may have been removed or you may no longer have access.
      </Banner>
    );
  }

  const code = swiftSetupCode(websiteId, ingestBase);
  const recentEventsUrl = renderUrl(`/websites/${websiteId}/app-reports/recent-events`, {
    testMode: 'true',
  });

  return (
    <div
      className={styles.screen}
      style={{ display: 'flex', flexDirection: 'column', gap: 24, minWidth: '0' }}
    >
      <PageHeader
        title="Setup"
        description="Connect a verified SDK to this app, then confirm its first test signal in Maap."
        showBorder={false}
      />

      <Stack direction="column" gap={1.5}>
        <Text element="h2" variant="h4">
          Connection details
        </Text>
        <div className={styles.prose}>
          <Text color="secondary">
            These values route events to this app. They are identifiers, not credentials.
          </Text>
        </div>
        <div className={styles.identityGrid}>
          <div className={styles.valueCard}>
            <Text weight="medium">App ID</Text>
            <div className={styles.valueRow}>
              <code className={styles.codeValue}>{websiteId}</code>
              <CopyButton value={websiteId} label="Copy app ID" />
            </div>
          </div>
          <div className={styles.valueCard}>
            <Text weight="medium">Self-hosted ingest base</Text>
            <div className={styles.valueRow}>
              <code className={styles.codeValue}>{ingestBase}</code>
              <CopyButton value={ingestBase} label="Copy ingest base" />
            </div>
          </div>
        </div>
        <Banner variant="info" title="Leave the SDK namespace unset">
          <div className={styles.prose}>
            Maap uses the App ID to select the app. A TelemetryDeck namespace changes the endpoint;
            it is not an organization or team identifier.
          </div>
        </Banner>
      </Stack>

      <Stack direction="column" gap={1.5}>
        <Text element="h2" variant="h4">
          Set up the Swift SDK
        </Text>
        <details>
          <summary>Other SDKs</summary>
          <div className={styles.prose}>
            <Text color="secondary">
              Only Swift {SWIFT_VERSION} is verified with Maap. Before using another SDK, check its
              ingest URL, request body, and Test Mode behavior.
            </Text>
          </div>
        </details>
      </Stack>

      <Stack direction="column" gap={2.5}>
        <ol className={styles.steps}>
          <li className={styles.step}>
            <Stack direction="column" minWidth={0}>
              <Text element="h2" variant="h6">
                Add the exact Swift package version
              </Text>
              <div className={styles.prose}>
                <Text color="secondary">
                  In Xcode, add the package URL and choose Exact Version {SWIFT_VERSION}.
                </Text>
              </div>
              <div className={styles.codeShell}>
                <pre className={styles.codeBlock}>{SWIFT_PACKAGE_URL}</pre>
                <div className={styles.copyButton}>
                  <CopyButton value={SWIFT_PACKAGE_URL} label="Copy Swift package URL" />
                </div>
              </div>
            </Stack>
          </li>

          <li className={styles.step}>
            <Stack direction="column" minWidth={0}>
              <Text element="h2" variant="h6">
                Initialize once from the app entry point
              </Text>
              <div className={styles.prose}>
                <Text color="secondary">
                  Keep the namespace unset. The base URL must end before <code>/v2/</code>; the SDK
                  appends that path.
                </Text>
              </div>
              <div className={styles.codeShell}>
                <pre className={styles.codeBlock}>{code}</pre>
                <div className={styles.copyButton}>
                  <CopyButton value={code} label="Copy Swift setup code" />
                </div>
              </div>
            </Stack>
          </li>

          <li className={styles.step}>
            <Stack direction="column" minWidth={0}>
              <Text element="h2" variant="h6">
                Send a test signal from a Debug build
              </Text>
              <div className={styles.prose}>
                <Text color="secondary">
                  Track a screen or a non-identifying named action. Do not submit a synthetic event
                  from this production dashboard.
                </Text>
              </div>
            </Stack>
          </li>

          <li className={styles.step}>
            <Stack direction="column" minWidth={0}>
              <Text element="h2" variant="h6">
                Verify it in Test Mode
              </Text>
              <div className={styles.prose}>
                <Text color="secondary">
                  Open Recent Events with Test Mode enabled and look for the fresh signal from your
                  device.
                </Text>
              </div>
              <Stack gap={0}>
                <LinkButton href={recentEventsUrl} variant="primary">
                  <CheckCircle2 size={16} aria-hidden />
                  Open Recent Events in Test Mode
                </LinkButton>
              </Stack>
            </Stack>
          </li>
        </ol>

        <Banner variant="info" title="Confirm the ingest route before shipping">
          <p className={styles.prose}>
            The URL above is this Maap server&apos;s origin. Your operator must allow the app to
            reach <code>/v2/</code> over HTTPS without an interactive dashboard login. Never embed
            access tokens, API keys or passwords in the app.
          </p>
        </Banner>
      </Stack>
    </div>
  );
}
