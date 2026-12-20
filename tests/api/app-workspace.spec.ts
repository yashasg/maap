import { expect, test } from './fixtures';
import { dateRange, TIMEZONE } from './helpers/dates';
import {
  createTeam,
  createWebsite,
  deleteTeam,
  deleteWebsite,
  uniqueName,
} from './helpers/entities';

test('only owners can replace browser origins independently of app information', async ({
  admin,
  api,
  user,
  seed,
}) => {
  const team = await createTeam(admin);
  const website = await createWebsite(admin, { teamId: team.id, domain: 'app.ios' });
  const personal = await createWebsite(user);
  const path = `/api/websites/${website.id}/browser-origins`;
  const personalPath = `/api/websites/${personal.id}/browser-origins`;
  const input = { origins: ['HTTPS://Example.org:443/', 'https://example.org:8443'] };
  const normalized = { origins: ['https://example.org', 'https://example.org:8443'] };
  try {
    const member = await admin.post(`/api/teams/${team.id}/users`, {
      userId: seed.user.id,
      role: 'team-manager',
    });
    expect(member.status).toBe(200);
    expect((await api.get(path)).status).toBe(401);
    expect((await api.post(path, input)).status).toBe(401);
    expect((await user.get(`/api/websites/${website.id}/app-settings`)).body.canWrite).toBe(true);
    expect((await user.get(path)).status).toBe(403);
    expect((await user.post(path, input)).status).toBe(403);
    expect((await admin.post(personalPath, input)).status).toBe(403);
    expect((await user.post(personalPath, input)).body).toEqual(normalized);
    expect((await admin.get(path)).body).toEqual({ origins: [] });
    expect((await admin.post(path, input)).body).toEqual(normalized);
    for (const origins of [
      ['https://*.example.org'],
      ['https://example.org/path'],
      ['https://example.org', 'https://EXAMPLE.org:443/'],
    ]) {
      expect((await admin.post(path, { origins })).status).toBe(400);
    }
    expect((await admin.get(path)).body).toEqual(normalized);
    expect((await admin.get(`/api/websites/${website.id}`)).body.domain).toBe('app.ios');
    expect((await admin.post(path, { origins: [] })).body).toEqual({ origins: [] });
    expect((await user.get(personalPath)).body).toEqual(normalized);
  } finally {
    await deleteWebsite(user, personal.id);
    await deleteWebsite(admin, website.id);
    await deleteTeam(admin, team.id);
  }
});

test('GET app report endpoints return data for an authorized user', async ({ admin, seed }) => {
  const base = `/api/websites/${seed.website.id}/app-reports`;
  const params = { ...dateRange(seed), timezone: TIMEZONE };
  const reports = [
    'accessibility',
    'activation',
    'devices',
    'event-types',
    'overview',
    'retention',
  ];

  for (const report of reports) {
    const response = await admin.get(`${base}/${report}`, { params });
    expect(response.status, `${report}: ${response.text}`).toBe(200);
  }

  const versions = await admin.get(`${base}/versions`, {
    params: { ...params, dimension: 'appVersion' },
  });
  expect(versions.status, `versions: ${versions.text}`).toBe(200);
});

test('SDK defaults feed Accessibility and Activation separately for release and test', async ({
  api,
  admin,
  seed,
}) => {
  test.skip(seed.db === 'clickhouse', 'App reports query PostgreSQL event storage only');
  const { id } = await createWebsite(admin);
  const base = `/api/websites/${id}`;
  const signal = { appID: id, type: 'sdk.fixture', clientUser: 'a'.repeat(64) };
  const payload = {
    'TelemetryDeck.Accessibility.preferredContentSizeCategory': 'AccessibilityXL',
    'TelemetryDeck.Accessibility.isBoldTextEnabled': 'false',
    'TelemetryDeck.Accessibility.isReduceMotionEnabled': 'true',
    'TelemetryDeck.Accessibility.isReduceTransparencyEnabled': '0',
    'TelemetryDeck.Accessibility.isDarkerSystemColorsEnabled': '1',
    'TelemetryDeck.Accessibility.shouldDifferentiateWithoutColor': 'false',
    'TelemetryDeck.Accessibility.isInvertColorsEnabled': 'true',
    'TelemetryDeck.AppInfo.versionAndBuildNumber': '1.2.3 (build 42)',
    'TelemetryDeck.Device.architecture': 'arm64',
    'TelemetryDeck.Device.screenScaleFactor': '3.0',
    'TelemetryDeck.Device.systemMajorVersion': 'iOS 18',
    'TelemetryDeck.Device.timeZone': 'UTC+5:30',
    'TelemetryDeck.Calendar.hourOfDay': '24',
    'TelemetryDeck.Calendar.dayOfWeek': '7',
    'TelemetryDeck.Calendar.isWeekend': 'true',
    'TelemetryDeck.Calendar.dayOfMonth': '31',
    'TelemetryDeck.Calendar.dayOfYear': '366',
    'TelemetryDeck.Calendar.weekOfYear': '53',
    'TelemetryDeck.Calendar.monthOfYear': '12',
    'TelemetryDeck.Calendar.quarterOfYear': '4',
    'TelemetryDeck.Retention.totalSessionsCount': '2',
    'TelemetryDeck.Retention.averageSessionSeconds': '300',
    'TelemetryDeck.RunContext.isAppStore': 'true',
    'TelemetryDeck.RunContext.isDebug': 'false',
    'TelemetryDeck.RunContext.isSimulator': 'false',
    'TelemetryDeck.RunContext.isTestFlight': 'false',
    'TelemetryDeck.RunContext.locale': 'en_US',
    'TelemetryDeck.RunContext.targetEnvironment': 'native',
    'TelemetryDeck.SDK.nameAndVersion': 'SwiftSDK 2.14.2',
    'TelemetryDeck.UserPreference.region': 'US',
  };
  const startAt = Date.now() - 60_000;
  try {
    const result = await api.post('/v2/', [
      {
        ...signal,
        payload: {
          ...payload,
          'TelemetryDeck.Accessibility.unknown': 'true',
          'TelemetryDeck.Device.systemMajorMinorVersion': 'iOS 18.4',
          'TelemetryDeck.Retention.distinctDaysUsed': '2',
          'TelemetryDeck.RunContext.extensionIdentifier': 'private',
        },
      },
      {
        ...signal,
        payload: {
          'TelemetryDeck.Accessibility.preferredContentSizeCategory': 'private',
          'TelemetryDeck.Accessibility.isBoldTextEnabled': 'maybe',
          'TelemetryDeck.Retention.totalSessionsCount': '2147483648',
          surface: 'home',
        },
      },
      {
        ...signal,
        isTestMode: 'true',
        payload: {
          'TelemetryDeck.Accessibility.preferredContentSizeCategory': 'L',
          'TelemetryDeck.Accessibility.isBoldTextEnabled': 'true',
          'TelemetryDeck.Retention.totalSessionsCount': '2',
          'TelemetryDeck.Retention.averageSessionSeconds': '299',
        },
      },
    ]);
    expect(result.body).toEqual({ accepted: 3, rejected: 0, dropped: 0 });
    const params = { startAt, endAt: Date.now() + 60_000, timezone: TIMEZONE };
    const stored = await admin.get<{ propertyName: string }[]>(`${base}/event-data/fields`, {
      params,
    });
    expect(stored.status).toBe(200);
    expect(stored.body.map(field => field.propertyName).sort()).toEqual(
      [...Object.keys(payload), 'surface'].sort(),
    );

    const path = `${base}/app-reports/accessibility`;
    const release = await admin.get(path, { params });
    const testMode = await admin.get(path, { params: { ...params, testMode: 'true' } });
    expect(release.status).toBe(200);
    expect(testMode.status).toBe(200);
    const labels = ['Accessibility extra large', 'Off', 'On', 'Off', 'On', 'Off', 'On'];
    expect(release.body.reports).toHaveLength(labels.length);
    for (const [index, label] of labels.entries()) {
      expect(release.body.reports[index]).toMatchObject({
        totalSignals: 2,
        reportedSignals: 1,
        values: expect.arrayContaining([
          { label, signals: 1 },
          { label: 'Not reported', signals: 1 },
        ]),
      });
    }
    expect(testMode.body.reports[0].values).toEqual([{ label: 'Large', signals: 1 }]);
    expect(testMode.body.reports[1]).toMatchObject({
      totalSignals: 1,
      reportedSignals: 1,
      values: expect.arrayContaining([{ label: 'On', signals: 1 }]),
    });
    expect(testMode.body.reports[2]).toMatchObject({ totalSignals: 1, reportedSignals: 0 });

    const activation = `${base}/app-reports/activation`;
    const releaseActivation = await admin.get(activation, { params });
    const testActivation = await admin.get(activation, { params: { ...params, testMode: 'true' } });
    expect(releaseActivation.status).toBe(200);
    expect(testActivation.status).toBe(200);
    expect(releaseActivation.body).toMatchObject({
      configuration: { coreReady: true, missingKeys: [] },
      scope: { activationInputSignals: 1, activatedUsers: 1 },
      patterns: {
        hourOfDay: [{ key: '24', count: 1 }],
        dayOfWeek: [{ key: '7', count: 1 }],
        weekpart: [{ key: 'Weekend', count: 1 }],
      },
    });
    expect(testActivation.body.scope).toMatchObject({
      activationInputSignals: 1,
      activatedUsers: 0,
    });
  } finally {
    await deleteWebsite(admin, id);
  }
});

test('workspace APIs persist app settings, notebooks, folders, metrics, and discovery', async ({
  admin,
  seed,
}) => {
  const website = await createWebsite(admin, { name: uniqueName('app-workspace') });
  const base = `/api/websites/${website.id}`;

  try {
    const discovery = await admin.get('/api/me/discovery');
    expect(discovery.status).toBe(200);

    const savedDiscovery = await admin.post('/api/me/discovery', { choice: 'recommendation' });
    expect(savedDiscovery.status).toBe(200);
    expect(savedDiscovery.body).toEqual({ choice: 'recommendation' });

    const settings = await admin.get(`${base}/app-settings`);
    expect(settings.status).toBe(200);
    expect(settings.body).toMatchObject({ websiteId: website.id, canWrite: true });

    const updatedSettings = await admin.post(`${base}/app-settings`, {
      overviewLayout: 'application',
      colorScheme: 'vibrant',
      revenueDisplayMode: 'none',
    });
    expect(updatedSettings.status).toBe(200);
    expect(updatedSettings.body).toMatchObject({
      websiteId: website.id,
      overviewLayout: 'application',
      colorScheme: 'vibrant',
      revenueDisplayMode: 'none',
      canWrite: true,
    });

    const notebooks = await admin.get(`${base}/notebooks`);
    expect(notebooks.status).toBe(200);
    expect(notebooks.body).toMatchObject({ data: [], canWrite: true });

    const createdNotebook = await admin.post(`${base}/notebooks`, {
      title: 'Release notes',
      content: {
        version: 1,
        blocks: [{ id: 'summary', type: 'paragraph', text: 'Initial findings' }],
      },
    });
    expect(createdNotebook.status).toBe(200);
    expect(createdNotebook.body).toMatchObject({
      websiteId: website.id,
      title: 'Release notes',
    });

    const notebookPath = `${base}/notebooks/${createdNotebook.body.id}`;
    const notebook = await admin.get(notebookPath);
    expect(notebook.status).toBe(200);
    expect(notebook.body).toMatchObject({
      data: { id: createdNotebook.body.id, title: 'Release notes' },
      canWrite: true,
    });

    const updatedNotebook = await admin.post(notebookPath, {
      title: 'Release review',
      content: {
        version: 1,
        blocks: [{ id: 'summary', type: 'paragraph', text: 'Reviewed findings' }],
      },
    });
    expect(updatedNotebook.status).toBe(200);
    expect(updatedNotebook.body).toMatchObject({
      id: createdNotebook.body.id,
      title: 'Release review',
    });

    const metrics = await admin.post('/api/websites/card-metrics', {
      websiteIds: [website.id],
      startAt: seed.range.startAt,
      endAt: Date.now(),
      testMode: false,
    });
    expect(metrics.status).toBe(200);
    expect(metrics.body.data).toEqual([
      expect.objectContaining({ websiteId: website.id, users: 0, errors: 0 }),
    ]);

    const folders = await admin.get('/api/workspace-folders');
    expect(folders.status).toBe(200);

    const createdFolder = await admin.post('/api/workspace-folders', {
      name: uniqueName('release'),
    });
    expect(createdFolder.status).toBe(200);

    const assigned = await admin.put('/api/workspace-folders', {
      websiteId: website.id,
      folderId: createdFolder.body.id,
    });
    expect(assigned.status).toBe(200);

    const assignedFolders = await admin.get('/api/workspace-folders');
    expect(assignedFolders.status).toBe(200);
    expect(assignedFolders.body.assignments).toContainEqual({
      websiteId: website.id,
      folderId: createdFolder.body.id,
    });

    const movedToRoot = await admin.put('/api/workspace-folders', {
      websiteId: website.id,
      folderId: null,
    });
    expect(movedToRoot.status).toBe(200);
  } finally {
    await deleteWebsite(admin, website.id);
  }
});
