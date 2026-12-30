import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, copyFile, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { GET as getAppIcon, resolveAppIconUrl } from '../../src/app/app-icon/route.ts';
import { DOMAIN_REGEX } from '../../src/lib/constants.ts';
import { ingestBatch, mapSignal } from '../../src/lib/telemetrydeck.ts';

const [navigation, action] = JSON.parse(
  await readFile(new URL('./representative-swift-batch.json', import.meta.url), 'utf8'),
);
const now = Date.parse('2026-03-01T10:23:00Z');

test('maps navigation to a pageview with app dimensions and only selected SDK properties', () => {
  const { type, payload } = mapSignal(navigation, {}, now);
  assert.equal(type, 'event');
  assert.equal(payload.name, undefined);
  assert.equal(payload.url, '/library');
  assert.equal(payload.website, navigation.appID.toLowerCase());
  assert.equal(payload.hostname, 'app.ios');
  assert.equal(payload.id, navigation.clientUser);
  assert.ok(!JSON.stringify(payload).includes(navigation.sessionID));
  assert.equal(payload.timestamp, undefined);
  assert.equal(payload.device, 'tablet');
  assert.equal(payload.os, 'iOS 18.4');
  assert.equal(payload.screen, '834x1194');
  assert.equal(payload.language, 'fr-CA');
  assert.equal(payload.browser, 'App 1.2.3');
  assert.match(payload.userAgent, /iPad; CPU OS 18_4_1.*Version\/18\.4.*Safari/);
  assert.deepEqual({ ...payload.data }, {
    shelf: 'fiction',
    'TelemetryDeck.AppInfo.version': '1.2.3',
    'TelemetryDeck.AppInfo.buildNumber': '42',
    'TelemetryDeck.Device.modelName': 'iPad14,3',
    'TelemetryDeck.Device.operatingSystem': 'iOS',
    'TelemetryDeck.Device.systemVersion': 'iOS 18.4.1',
    'TelemetryDeck.Device.screenResolutionWidth': '834.0',
    'TelemetryDeck.Device.screenResolutionHeight': '1194.0',
    'TelemetryDeck.UserPreference.language': 'fr-CA',
    'TelemetryDeck.UserPreference.region': 'CA',
    'TelemetryDeck.Accessibility.isBoldTextEnabled': 'false',
    'TelemetryDeck.Retention.totalSessionsCount': '4',
    appVersion: '1.2.3',
    buildNumber: '42',
    modelName: 'iPad14,3',
    systemVersion: 'iOS 18.4.1',
    locale: 'fr_CA',
    region: 'CA',
  });
});

test('browser transport ignores reload-random IDs and native overrides without changing native mapping', async () => {
  const payloads = [];
  const send = async request => {
    payloads.push((await request.json()).payload);
    assert.equal(request.headers.get('user-agent'), 'Browser/1');
    return Response.json({});
  };
  for (const id of ['a', 'b', 'c', 'd', 'e']) {
    await ingestBatch(
      request(JSON.stringify([{ ...navigation, clientUser: id.repeat(64) }]), {
        origin: 'https://kashiworks.com',
        'user-agent': 'Browser/1',
      }),
      send,
      { hostname: 'app.ios' },
    );
  }
  assert.equal(payloads.length, 5);
  for (const payload of payloads) {
    assert.equal(payload.hostname, 'kashiworks.com');
    assert.equal(payload.url, '/library');
    for (const key of ['id', 'userAgent', 'browser', 'os', 'device', 'name']) {
      assert.equal(payload[key], undefined, key);
    }
  }
  assert.equal(mapSignal(navigation).payload.id, navigation.clientUser);
});

test('keeps custom signals named, promotes floatValue, supports aliases and exact opt-ins', () => {
  const { payload } = mapSignal(
    {
      ...action,
      floatValue: 0,
      payload: {
        ...action.payload,
        appVersion: 'wrong', // Canonical key wins over its deprecated alias.
        modelName: 'iPhone17,1',
        operatingSystem: 'iOS',
        majorMinorSystemVersion: '18.4',
        preferredLanguage: 'en-US',
        'TelemetryDeck.RunContext.isTestFlight': 'true',
        'TelemetryDeck.RunContext.locale': 'en_US',
        isTestFlight: 'true',
        value: '003', // Never coerce app-defined strings to numbers.
      },
    },
    {
      hostname: 'library.ios',
      allowedKeys: new Set(['TelemetryDeck.RunContext.isTestFlight', 'value']),
    },
    now,
  );
  assert.equal(payload.name, action.type);
  assert.equal(payload.url, '/');
  assert.equal(payload.hostname, 'library.ios');
  assert.equal(payload.browser, 'App 1.2.3');
  assert.equal(payload.os, 'iOS 18.4');
  assert.equal(payload.language, 'en-US');
  assert.equal(payload.device, 'mobile');
  assert.match(payload.userAgent, /iPhone; CPU iPhone OS 18_4.*Safari/);
  assert.deepEqual({ ...payload.data }, {
    value: '003',
    'TelemetryDeck.RunContext.isTestFlight': 'true',
    floatValue: 0,
  });
});

test('keeps app, SDK, and device report values at event grain without widening the allowlist', () => {
  const clientUser = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  const first = mapSignal({
    appID: action.appID,
    clientUser,
    type: 'TelemetryDeck.Navigation.pathChanged',
    payload: {
      'TelemetryDeck.Navigation.destinationPath': '/first',
      'TelemetryDeck.AppInfo.version': '1.2.3',
      'TelemetryDeck.AppInfo.buildNumber': '42',
      'TelemetryDeck.SDK.name': 'SwiftSDK',
      'TelemetryDeck.SDK.version': '2.9.0',
      'TelemetryDeck.Device.operatingSystem': 'iOS',
      'TelemetryDeck.Device.platform': 'iOS',
      'TelemetryDeck.Device.orientation': 'portrait',
      'TelemetryDeck.Device.screenResolutionWidth': '834.0',
      'TelemetryDeck.Device.screenResolutionHeight': '1194.0',
      'TelemetryDeck.RunContext.language': 'en',
      'TelemetryDeck.UserPreference.colorScheme': 'dark',
      'TelemetryDeck.UserPreference.language': 'fr',
      'TelemetryDeck.UserPreference.region': 'CA',
      'TelemetryDeck.UserPreference.layoutDirection': 'leftToRight',
      'TelemetryDeck.Error.category': 'thrown-exception',
      'TelemetryDeck.Error.id': 'ImportObject.jsonDecode',
      'TelemetryDeck.Error.message': '/Users/alice/private.json could not be decoded',
      'TelemetryDeck.Accessibility.isBoldTextEnabled': 'true',
      'TelemetryDeck.Accessibility.isReduceMotionEnabled': 'false',
      'TelemetryDeck.Accessibility.preferredContentSizeCategory': 'AccessibilityS',
      'TelemetryDeck.Accessibility.isInvertColorsEnabled': 'private',
      'TelemetryDeck.Accessibility.unknown': 'true',
      'TelemetryDeck.SDK.nameAndVersion': 'SwiftSDK 2.9.0',
      'TelemetryDeck.Calendar.hourOfDay': '25',
      'TelemetryDeck.Retention.totalSessionsCount': '2147483648',
      'TelemetryDeck.Retention.averageSessionSeconds': '-1',
      'TelemetryDeck.RunContext.isSimulator': 'maybe',
      'TelemetryDeck.RunContext.extensionIdentifier': 'private',
      'TelemetryDeck.Private.installID': 'private-first',
      releaseChannel: 'stable',
    },
  }).payload;
  const second = mapSignal({
    appID: action.appID,
    clientUser,
    type: 'MAAP.secondLaunch',
    payload: {
      'TelemetryDeck.AppInfo.version': '1.3.0',
      'TelemetryDeck.AppInfo.buildNumber': '43',
      'TelemetryDeck.SDK.version': '3.0.0',
      'TelemetryDeck.Device.operatingSystem': 'iOS',
      'TelemetryDeck.Device.platform': 'iOS',
      'TelemetryDeck.Device.orientation': 'landscape',
      'TelemetryDeck.Device.screenResolutionWidth': '1194.0',
      'TelemetryDeck.Device.screenResolutionHeight': '834.0',
      'TelemetryDeck.UserPreference.language': 'de',
      'TelemetryDeck.UserPreference.region': 'DE',
      'TelemetryDeck.UserPreference.layoutDirection': 'rightToLeft',
      'TelemetryDeck.UserPreference.colorScheme': 'light',
      'TelemetryDeck.Localization.locale': 'de_DE',
      'TelemetryDeck.Private.installID': 'private-second',
      releaseChannel: 'beta',
    },
  }).payload;

  assert.equal(first.name, undefined);
  assert.equal(second.name, 'MAAP.secondLaunch');
  assert.deepEqual({ ...first.data }, {
    'TelemetryDeck.AppInfo.version': '1.2.3',
    'TelemetryDeck.AppInfo.buildNumber': '42',
    'TelemetryDeck.SDK.name': 'SwiftSDK',
    'TelemetryDeck.SDK.nameAndVersion': 'SwiftSDK 2.9.0',
    'TelemetryDeck.SDK.version': '2.9.0',
    'TelemetryDeck.Device.operatingSystem': 'iOS',
    'TelemetryDeck.Device.platform': 'iOS',
    'TelemetryDeck.Device.orientation': 'portrait',
    'TelemetryDeck.Device.screenResolutionWidth': '834.0',
    'TelemetryDeck.Device.screenResolutionHeight': '1194.0',
    'TelemetryDeck.RunContext.language': 'en',
    'TelemetryDeck.UserPreference.colorScheme': 'dark',
    'TelemetryDeck.UserPreference.language': 'fr',
    'TelemetryDeck.UserPreference.region': 'CA',
    'TelemetryDeck.UserPreference.layoutDirection': 'leftToRight',
    'TelemetryDeck.Error.category': 'thrown-exception',
    'TelemetryDeck.Accessibility.isBoldTextEnabled': 'true',
    'TelemetryDeck.Accessibility.isReduceMotionEnabled': 'false',
    releaseChannel: 'stable',
  });
  assert.deepEqual({ ...second.data }, {
    'TelemetryDeck.AppInfo.version': '1.3.0',
    'TelemetryDeck.AppInfo.buildNumber': '43',
    'TelemetryDeck.SDK.version': '3.0.0',
    'TelemetryDeck.Device.operatingSystem': 'iOS',
    'TelemetryDeck.Device.platform': 'iOS',
    'TelemetryDeck.Device.orientation': 'landscape',
    'TelemetryDeck.Device.screenResolutionWidth': '1194.0',
    'TelemetryDeck.Device.screenResolutionHeight': '834.0',
    'TelemetryDeck.UserPreference.language': 'de',
    'TelemetryDeck.UserPreference.region': 'DE',
    'TelemetryDeck.UserPreference.layoutDirection': 'rightToLeft',
    'TelemetryDeck.UserPreference.colorScheme': 'light',
    releaseChannel: 'beta',
  });
  assert.equal(Object.hasOwn(second.data, 'TelemetryDeck.SDK.name'), false);
  assert.equal(Object.hasOwn(second.data, 'TelemetryDeck.RunContext.language'), false);
  assert.equal(Object.hasOwn(second.data, 'TelemetryDeck.Error.category'), false);
  assert.equal(Object.hasOwn(second.data, 'TelemetryDeck.Localization.locale'), false);

  const replaced = mapSignal(
    {
      appID: action.appID,
      clientUser,
      type: 'MAAP.allowedKeys',
      payload: {
        'TelemetryDeck.AppInfo.version': '9.9.9',
        'TelemetryDeck.SDK.name': 'SwiftSDK',
        'TelemetryDeck.Device.operatingSystem': 'iOS',
        'TelemetryDeck.UserPreference.colorScheme': 'dark',
        'TelemetryDeck.UserPreference.language': 'fr',
        'TelemetryDeck.Error.category': 'thrown-exception',
        'TelemetryDeck.Error.id': 'ImportObject.jsonDecode',
        'TelemetryDeck.Accessibility.isBoldTextEnabled': 'true',
        'TelemetryDeck.Accessibility.isReduceMotionEnabled': 'false',
        'TelemetryDeck.Accessibility.isInvertColorsEnabled': 'private',
        releaseChannel: 'custom',
      },
    },
    {
      allowedKeys: new Set([
        'releaseChannel',
        'TelemetryDeck.Error.id',
        'TelemetryDeck.Accessibility.isBoldTextEnabled',
        'TelemetryDeck.Accessibility.isInvertColorsEnabled',
      ]),
    },
  ).payload;
  assert.deepEqual({ ...replaced.data }, {
    'TelemetryDeck.Error.id': 'ImportObject.jsonDecode',
    'TelemetryDeck.Accessibility.isBoldTextEnabled': 'true',
    releaseChannel: 'custom',
  });
});

test('retains error IDs without messages by default and respects replacement keys', () => {
  const signal = {
    appID: action.appID,
    type: 'TelemetryDeck.Error.occurred',
    payload: {
      'TelemetryDeck.Error.id': 'ImportObject.jsonDecode',
      'TelemetryDeck.Error.message': 'private',
    },
  };
  assert.deepEqual({ ...mapSignal(signal).payload.data }, {
    'TelemetryDeck.Error.id': 'ImportObject.jsonDecode',
  });
  const allowedKeys = new Set(['TelemetryDeck.Error.message']);
  assert.deepEqual({ ...mapSignal(signal, { allowedKeys }).payload.data }, {
    'TelemetryDeck.Error.message': 'private',
  });
});

test('only signals older than five minutes enter send historical mode', () => {
  const at = Date.parse(action.receivedAt);
  const mapAt = now => mapSignal(action, {}, now).payload.timestamp;
  assert.equal(mapAt(at - 600000), undefined); // Device clock ahead.
  assert.equal(mapAt(at + 300000), undefined);
  assert.equal(mapAt(at + 300001), at / 1000);
  assert.equal(
    mapSignal({ ...action, receivedAt: '2026-03-01T05:20:31.999-05:00' }, {}, at + 301000)
      .payload.timestamp,
    at / 1000,
  );
});

test('test-mode signals tag events with test on the app website, or use testWebsiteId override', () => {
  const options = { testWebsiteId: '51e5d7e8-47d1-48fe-8545-59be78020636' };
  for (const isTestMode of ['true', true]) {
    const signal = { ...action, isTestMode };
    const mapped = mapSignal(signal);
    assert.equal(mapped.payload.website, action.appID.toLowerCase());
    assert.equal(mapped.payload.tag, 'test');
    assert.equal(mapSignal(signal, options).payload.website, options.testWebsiteId);
    assert.equal(mapSignal(signal, options).payload.tag, 'test');
  }
  assert.equal(mapSignal(action, options).payload.website, action.appID.toLowerCase());
  assert.equal(mapSignal(action, options).payload.tag, undefined);
  assert.throws(() => mapSignal({ ...action, isTestMode: 'unknown' }));
});

test('maps macOS and Android signals to platform hostnames, devices, and user agents', () => {
  const mac = mapSignal({
    ...action,
    payload: {
      ...action.payload,
      'TelemetryDeck.Device.operatingSystem': 'macOS',
      'TelemetryDeck.Device.systemMajorMinorVersion': 'macOS 15.2',
      'TelemetryDeck.Device.systemVersion': 'macOS 15.2.1',
      'TelemetryDeck.Device.modelName': 'Mac16,1',
    },
  }).payload;
  assert.equal(mac.hostname, 'app.macos');
  assert.equal(mac.device, 'desktop');
  assert.equal(mac.os, 'macOS 15.2');
  assert.match(mac.userAgent, /Macintosh; Intel Mac OS X 15_2_1.*Safari/);

  const android = mapSignal({
    ...action,
    payload: {
      ...action.payload,
      'TelemetryDeck.Device.operatingSystem': 'Android',
      'TelemetryDeck.Device.systemMajorMinorVersion': 'Android 15',
      'TelemetryDeck.Device.systemVersion': '15',
      'TelemetryDeck.Device.modelName': 'Pixel 9',
    },
  }).payload;
  assert.equal(android.hostname, 'app.android');
  assert.equal(android.device, 'mobile');
  assert.equal(android.os, 'Android 15');
  assert.match(android.userAgent, /Linux; Android 15; Pixel 9.*Mobile Safari/);
});

function request(body, headers = {}) {
  return new Request('https://metrics.example/v2/namespace/ios/', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
}

test('isolates partial failures and forwards fresh POSTs with client context', async t => {
  const log = t.mock.method(console, 'warn', () => {});
  const req = request(
    JSON.stringify([
      null,
      navigation,
      { ...action, clientUser: 'private-raw-id' },
      { ...action, receivedAt: 'invalid' },
      { ...action, payload: ['bad'] },
      { ...action, isTestMode: 'true' },
      { ...action, type: 'UnknownWebsite' },
      { ...action, type: 'WriterUnavailable' },
      action,
    ]),
    {
      'x-forwarded-for': '203.0.113.1',
      'cf-ipcountry': 'CA',
      'user-agent': 'App/42 CFNetwork',
      'content-length': '12345',
    },
  );
  const calls = [];
  const response = await ingestBatch(req, async r => {
    const { payload } = await r.json();
    calls.push({ request: r, payload });
    if (payload.name === 'UnknownWebsite') return Response.json({}, { status: 400 });
    if (payload.name === 'WriterUnavailable') throw new Error('private database details');
    return Response.json({ cache: 'private-token', sessionId: 'private-session' });
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { accepted: 3, rejected: 6, dropped: 0 });
  assert.deepEqual(calls.map(c => ({ name: c.payload.name, tag: c.payload.tag })), [
    { name: undefined, tag: undefined },
    { name: action.type, tag: 'test' },
    { name: 'UnknownWebsite', tag: undefined },
    { name: 'WriterUnavailable', tag: undefined },
    { name: action.type, tag: undefined },
  ]);
  assert.equal(new Set(calls.map(c => c.request)).size, 5);
  for (const { request: r } of calls) {
    assert.equal(r.method, 'POST');
    assert.equal(r.url, 'https://metrics.example/api/send');
    assert.equal(r.headers.get('x-forwarded-for'), '203.0.113.1');
    assert.equal(r.headers.get('cf-ipcountry'), 'CA');
    assert.equal(r.headers.get('user-agent'), 'App/42 CFNetwork');
    assert.equal(r.headers.get('content-type'), 'application/json');
    assert.equal(r.headers.get('content-length'), null);
  }
  assert.equal(req.headers.get('content-length'), '12345');
  assert.equal(log.mock.callCount(), 1);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[0].arguments), /private|library|203\.0\.113/);
});

test('requires a JSON array, but acknowledges empty and wholly rejected batches', async t => {
  const send = t.mock.fn(async () => Response.json({}, { status: 503 }));
  t.mock.method(console, 'warn', () => {});
  for (const malformed of ['', '{', 'null', '{}', JSON.stringify(action)]) {
    assert.equal((await ingestBatch(request(malformed), send)).status, 400);
  }
  const empty = await ingestBatch(request('[]'), send);
  assert.deepEqual(await empty.json(), { accepted: 0, rejected: 0, dropped: 0 });
  assert.equal(send.mock.callCount(), 0);
  const failed = await ingestBatch(request(JSON.stringify([action])), send);
  assert.equal(failed.status, 200);
  assert.deepEqual(await failed.json(), { accepted: 0, rejected: 1, dropped: 0 });
});

test('deploy.sh validates 40-hex SHA tags and updates .env atomically while preserving secrets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'maap-deploy-test-'));
  try {
    const script = join(dir, 'deploy.sh');
    await copyFile(new URL('../../deploy/maap/deploy.sh', import.meta.url), script);
    await chmod(script, 0o755);

    await writeFile(
      join(dir, 'docker'),
      `#!/bin/bash
printf "%s\\n" "$*" >> docker.log
if [[ "$*" == "compose config --images" ]]; then echo "example/maap:$MAAP_LEGACY_TAG"; fi
if [[ "$*" == "image inspect "* && ! -f legacy ]]; then echo rust; fi
if [[ "$*" == "compose exec -T db psql "* ]]; then echo t; fi
if [[ "$*" == "compose up "*umami && -f fail-migration ]]; then exit 1; fi
`,
      { mode: 0o755 },
    );
    await writeFile(
      join(dir, '.env'),
      'POSTGRES_PASSWORD=keep-db\nAPP_SECRET=keep-secret\nTWO_FACTOR_ENCRYPTION_KEY=keep-2fa\nUMAMI_IMAGE_TAG=0000000000000000000000000000000000000000\nTUNNEL_TOKEN=pending-cloudflare-tunnel-token\n',
      { mode: 0o600 },
    );

    for (const invalid of ['', 'latest', 'abc123', 'f335d2b06f275c3c6fa9552bfbb3cf546f4e95cd;rm']) {
      assert.throws(() =>
        execFileSync('bash', [script, invalid], {
          cwd: dir,
          env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
          stdio: 'pipe',
        }),
      );
    }

    const sha = 'f335d2b06f275c3c6fa9552bfbb3cf546f4e95cd';
    await writeFile(join(dir, 'backup.sh'), 'echo backup >> docker.log\n[[ ! -f fail-backup ]]\n');
    const telemetryId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const deploy = (websiteId = telemetryId) =>
      execFileSync('bash', [script, sha], {
        cwd: dir,
        env: {
          ...process.env,
          PATH: `${dir}:${process.env.PATH}`,
          BACKUP_DIR: dir,
          TUNNEL_TOKEN: 'eyJ-live-tunnel',
          MAAP_TELEMETRY_WEBSITE_ID: websiteId,
        },
        encoding: 'utf8',
      });
    assert.throws(() => deploy('not-a-uuid'));
    await writeFile(join(dir, 'fail-backup'), '');
    assert.throws(deploy);
    const backupLog = await readFile(join(dir, 'docker.log'), 'utf8');
    assert.match(backupLog, /backup\n$/);
    assert.doesNotMatch(backupLog, /compose up .*umami/);
    await rm(join(dir, 'fail-backup'));
    await writeFile(join(dir, 'fail-migration'), '');
    assert.throws(deploy);
    assert.doesNotMatch(
      await readFile(join(dir, 'docker.log'), 'utf8'),
      /heartbeat|up .*cloudflared/,
    );
    await rm(join(dir, 'fail-migration'));
    assert.match(deploy(), new RegExp(`Deployed ${sha}`));
    const envText = await readFile(join(dir, '.env'), 'utf8');
    assert.match(envText, new RegExp(`^UMAMI_IMAGE_TAG=${sha}$`, 'm'));
    assert.match(envText, /^TUNNEL_TOKEN=eyJ-live-tunnel$/m);
    assert.deepEqual(envText.match(/^MAAP_TELEMETRY_WEBSITE_ID=.*$/gm), [
      `MAAP_TELEMETRY_WEBSITE_ID=${telemetryId}`,
    ]);
    assert.match(envText, /^POSTGRES_PASSWORD=keep-db$/m);
    assert.match(envText, /^APP_SECRET=keep-secret$/m);
    assert.match(envText, /^TWO_FACTOR_ENCRYPTION_KEY=keep-2fa$/m);
    assert.equal((await stat(join(dir, '.env'))).mode & 0o777, 0o600);
    const dockerLog = await readFile(join(dir, 'docker.log'), 'utf8');
    assert.match(dockerLog, /backup\ncompose up .*db umami/);
    assert.match(dockerLog, /compose exec -T umami curl .*\/api\/heartbeat/);
    assert.doesNotMatch(dockerLog, /find \.next -type f/);
    await writeFile(join(dir, 'legacy'), '');
    deploy();
    assert.match(
      await readFile(join(dir, '.env'), 'utf8'),
      new RegExp(`^MAAP_LEGACY_TAG=${sha}$`, 'm'),
    );
    await rm(join(dir, 'legacy'));
    deploy('');
    assert.match(await readFile(join(dir, '.env'), 'utf8'), /^MAAP_TELEMETRY_WEBSITE_ID=$/m);
    assert.doesNotMatch(await readFile(join(dir, '.env'), 'utf8'), /MAAP_LEGACY_TAG/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('accepts App Store and Google Play URLs in DOMAIN_REGEX and resolves store icons', async () => {
  for (const valid of [
    'example.com',
    'app.ios',
    'https://apps.apple.com/us/app/xpenshare/id6741827585',
    'https://apps.apple.com/app/id6741827585?mt=12',
    'https://play.google.com/store/apps/details?id=com.yashasg.receiptscanner&hl=en_US',
  ]) {
    assert.match(valid, DOMAIN_REGEX);
  }

  const appleIcon = await resolveAppIconUrl(
    'https://apps.apple.com/us/app/xpenshare/id6741827585',
    async url => {
      assert.match(String(url), /itunes\.apple\.com\/lookup\?id=6741827585&country=us/);
      return Response.json({
        results: [{ artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/icon100.jpg' }],
      });
    },
  );
  assert.equal(appleIcon, 'https://is1-ssl.mzstatic.com/image/thumb/icon100.jpg');

  const playIcon = await resolveAppIconUrl(
    'https://play.google.com/store/apps/details?id=com.yashasg.receiptscanner',
    async () =>
      new Response(
        '<html><head><meta property="og:image" content="https://play-lh.googleusercontent.com/app-icon"></head></html>',
      ),
  );
  assert.equal(playIcon, 'https://play-lh.googleusercontent.com/app-icon');
});

test('GET /app-icon caches resolved store artwork, sets 24h/7d Cache-Control, and falls back to OS icons', async t => {
  assert.equal((await getAppIcon(new Request('https://metrics.example/app-icon'))).status, 400);

  let upstreamCalls = 0;
  t.mock.method(globalThis, 'fetch', async url => {
    upstreamCalls++;
    const href = String(url);
    if (href.includes('itunes.apple.com/lookup?id=6741827585')) {
      return Response.json({
        results: [{ artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/xpenshare.png' }],
      });
    }
    if (href === 'https://is1-ssl.mzstatic.com/image/thumb/xpenshare.png') {
      return new Response(new Uint8Array([137, 80, 78, 71]), {
        headers: { 'content-type': 'image/png' },
      });
    }
    return new Response(null, { status: 404 });
  });

  const storeUrl = 'https://apps.apple.com/us/app/xpenshare/id6741827585';
  const reqUrl = `https://metrics.example/app-icon?url=${encodeURIComponent(storeUrl)}`;
  const first = await getAppIcon(new Request(reqUrl));
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('content-type'), 'image/png');
  assert.equal(first.headers.get('cache-control'), 'public, max-age=86400, s-maxage=604800');
  assert.deepEqual(new Uint8Array(await first.arrayBuffer()), new Uint8Array([137, 80, 78, 71]));
  assert.equal(upstreamCalls, 2);

  // Second request for the same store URL is served from in-memory cache with 0 upstream calls.
  const second = await getAppIcon(new Request(reqUrl));
  assert.equal(second.status, 200);
  assert.equal(upstreamCalls, 2);

  // Unlisted/offline store URLs redirect (302) to the matching platform icon.
  const iosFallback = await getAppIcon(
    new Request('https://metrics.example/app-icon?url=https://apps.apple.com/app/id999999999'),
  );
  assert.equal(iosFallback.status, 302);
  assert.equal(iosFallback.headers.get('location'), 'https://metrics.example/images/os/ios.png');

  const macFallback = await getAppIcon(
    new Request('https://metrics.example/app-icon?url=https://apps.apple.com/app/id999999999?mt=12'),
  );
  assert.equal(macFallback.status, 302);
  assert.equal(macFallback.headers.get('location'), 'https://metrics.example/images/os/mac-os.png');

  const androidFallback = await getAppIcon(
    new Request(
      'https://metrics.example/app-icon?url=https://play.google.com/store/apps/details?id=com.missing.app',
    ),
  );
  assert.equal(androidFallback.status, 302);
  assert.equal(
    androidFallback.headers.get('location'),
    'https://metrics.example/images/os/android-os.png',
  );
});

test('every frontend query hook route in src/components/hooks/queries is registered in Rust router', async () => {
  const rustDir = new URL('../../rust/src/', import.meta.url);
  const rustFiles = (await readdir(rustDir)).filter(f => f.endsWith('.rs'));
  const rustSource = (
    await Promise.all(rustFiles.map(f => readFile(new URL(f, rustDir), 'utf8')))
  ).join('\n');

  const registeredPatterns = new Set();
  for (const match of rustSource.matchAll(/["'](\/api\/[^"']+)["']/g)) {
    registeredPatterns.add(match[1].replace(/\{[^}]+\}/g, ':param'));
  }

  const analyticsSource = await readFile(
    new URL('../../rust/src/analytics_api.rs', import.meta.url),
    'utf8',
  );
  const emptyArrayBlock =
    analyticsSource.match(
      /for path in \[([^\]]+)\]\s*\{\s*router = router\.route\(path, get\(empty_array\)\)/,
    )?.[1] || '';
  const emptyArrayPatterns = new Set(
    [...emptyArrayBlock.matchAll(/["'](\/api\/[^"']+)["']/g)].map(m =>
      m[1].replace(/\{[^}]+\}/g, ':param'),
    ),
  );

  const hooksDir = new URL('../../src/components/hooks/queries/', import.meta.url);
  const hookFiles = (await readdir(hooksDir)).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'));
  const missing = [];
  const wrongPagedShape = [];

  for (const file of hookFiles) {
    const content = await readFile(new URL(file, hooksDir), 'utf8');
    const isPaged = content.includes('usePagedQuery');
    for (const match of content.matchAll(/(?:[`'"])(\/(?:admin|auth|2fa|me|dashboard|websites|realtime|teams|users|links|pixels|boards|share)[^`'"]*?)(?:[`'"])/g)) {
      const raw = match[1];
      if (raw === '/websites/${websiteId}/${feature}') {
        for (const feat of ['funnels', 'goals']) {
          const norm = `/api/websites/:param/${feat}`;
          if (!registeredPatterns.has(norm)) missing.push(`${file}: ${norm}`);
          if (isPaged && emptyArrayPatterns.has(norm)) wrongPagedShape.push(`${file}: ${norm}`);
        }
        continue;
      }
      if (raw.includes('${feature}') || raw.includes('${path}') || raw.includes('${scope}')) continue;
      const normalized = `/api${raw}`.replace(/\$\{[^}]+\}/g, ':param').replace(/\/+$/, '');
      if (!registeredPatterns.has(normalized)) {
        missing.push(`${file}: ${raw} (expected ${normalized})`);
      }
      if (isPaged && emptyArrayPatterns.has(normalized)) {
        wrongPagedShape.push(`${file}: ${normalized} uses usePagedQuery but is mapped to empty_array`);
      }
    }
  }

  assert.deepEqual(missing, []);
  assert.deepEqual(wrongPagedShape, []);
});

