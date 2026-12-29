// SwiftSDK sends a JSON array, with SDK metadata and app-defined parameters sharing
// each signal's flat payload dictionary. Never spread a signal into an /api/send body.
const defaultSdkKeys = new Set([
  'TelemetryDeck.Accessibility.preferredContentSizeCategory',
  'TelemetryDeck.Accessibility.isBoldTextEnabled',
  'TelemetryDeck.Accessibility.isReduceMotionEnabled',
  'TelemetryDeck.Accessibility.isReduceTransparencyEnabled',
  'TelemetryDeck.Accessibility.isDarkerSystemColorsEnabled',
  'TelemetryDeck.Accessibility.shouldDifferentiateWithoutColor',
  'TelemetryDeck.Accessibility.isInvertColorsEnabled',
  'TelemetryDeck.AppInfo.version',
  'TelemetryDeck.AppInfo.buildNumber',
  'TelemetryDeck.AppInfo.versionAndBuildNumber',
  'TelemetryDeck.Calendar.hourOfDay',
  'TelemetryDeck.Calendar.dayOfWeek',
  'TelemetryDeck.Calendar.isWeekend',
  'TelemetryDeck.Calendar.dayOfMonth',
  'TelemetryDeck.Calendar.dayOfYear',
  'TelemetryDeck.Calendar.weekOfYear',
  'TelemetryDeck.Calendar.monthOfYear',
  'TelemetryDeck.Calendar.quarterOfYear',
  'TelemetryDeck.Device.architecture',
  'TelemetryDeck.Device.modelName',
  'TelemetryDeck.Device.operatingSystem',
  'TelemetryDeck.Device.platform',
  'TelemetryDeck.Device.orientation',
  'TelemetryDeck.Device.screenResolutionWidth',
  'TelemetryDeck.Device.screenResolutionHeight',
  'TelemetryDeck.Device.screenScaleFactor',
  'TelemetryDeck.Device.systemMajorVersion',
  'TelemetryDeck.Device.systemVersion',
  'TelemetryDeck.Device.timeZone',
  'TelemetryDeck.Retention.totalSessionsCount',
  'TelemetryDeck.Retention.averageSessionSeconds',
  'TelemetryDeck.RunContext.isAppStore',
  'TelemetryDeck.RunContext.isDebug',
  'TelemetryDeck.RunContext.isSimulator',
  'TelemetryDeck.RunContext.isTestFlight',
  'TelemetryDeck.RunContext.language',
  'TelemetryDeck.RunContext.locale',
  'TelemetryDeck.RunContext.targetEnvironment',
  'TelemetryDeck.UserPreference.colorScheme',
  'TelemetryDeck.UserPreference.language',
  'TelemetryDeck.UserPreference.region',
  'TelemetryDeck.UserPreference.layoutDirection',
  'TelemetryDeck.Error.category',
  'TelemetryDeck.SDK.name',
  'TelemetryDeck.SDK.nameAndVersion',
  'TelemetryDeck.SDK.version',
]);

const sdkIntegerLimits = new Map([
  ['TelemetryDeck.Calendar.hourOfDay', 24],
  ['TelemetryDeck.Calendar.dayOfWeek', 7],
  ['TelemetryDeck.Calendar.dayOfMonth', 31],
  ['TelemetryDeck.Calendar.dayOfYear', 366],
  ['TelemetryDeck.Calendar.weekOfYear', 53],
  ['TelemetryDeck.Calendar.monthOfYear', 12],
  ['TelemetryDeck.Calendar.quarterOfYear', 4],
  ['TelemetryDeck.Retention.totalSessionsCount', 2147483647],
]);

function validSdkValue(key: string, value: string) {
  const max = sdkIntegerLimits.get(key);
  if (max) return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= max;
  switch (key) {
    case 'TelemetryDeck.Accessibility.preferredContentSizeCategory':
      return /^(XS|S|(?:Accessibility)?(?:M|L|XL|XXL|XXXL))$/.test(value);
    case 'TelemetryDeck.Calendar.isWeekend':
    case 'TelemetryDeck.RunContext.isAppStore':
    case 'TelemetryDeck.RunContext.isDebug':
    case 'TelemetryDeck.RunContext.isSimulator':
    case 'TelemetryDeck.RunContext.isTestFlight':
      return /^(true|false)$/i.test(value);
    case 'TelemetryDeck.Retention.averageSessionSeconds':
    case 'TelemetryDeck.Device.screenScaleFactor':
      return /^\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value));
    default:
      return !key.startsWith('TelemetryDeck.Accessibility.') || /^(true|false|0|1)$/i.test(value);
  }
}

interface Options {
  hostname?: string;
  browserOrigin?: string;
  testWebsiteId?: string;
  allowedKeys?: ReadonlySet<string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function dimension(value?: string) {
  const n = Number(value);
  return Number.isFinite(n) && Math.round(n) > 0 ? Math.round(n) : undefined;
}

function eventTimestamp(receivedAt: unknown, now: number) {
  if (receivedAt === undefined) return undefined;
  // Swift's yyyy-MM-dd'T'HH:mm:ssZ uses +0000. Also accept ISO offsets and fractions.
  if (
    typeof receivedAt !== 'string' ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/.test(receivedAt)
  ) {
    throw new Error('Invalid receivedAt');
  }
  const time = Date.parse(receivedAt);
  if (!Number.isFinite(time)) throw new Error('Invalid receivedAt');
  // Supplying *any* timestamp puts send into historical session mode. Let it use
  // its normal visit clock for recent signals (including devices ahead of us).
  return now - time > 5 * 60 * 1000 ? Math.floor(time / 1000) : undefined;
}

export function mapSignal(signal: unknown, options: Options = {}, now = Date.now()) {
  if (
    !isRecord(signal) ||
    typeof signal.type !== 'string' ||
    !signal.type.trim() ||
    typeof signal.appID !== 'string' ||
    !signal.appID.trim()
  ) {
    throw new Error('Missing signal type or appID');
  }

  const test = signal.isTestMode;
  if (test !== undefined && !['true', 'false', true, false].some(v => v === test)) {
    throw new Error('Invalid isTestMode');
  }
  const isTest = test === 'true' || test === true;
  // ponytail: tag='test' on the same appID website lets Umami's native tag filter power the Test Mode toggle without schema changes
  const website = isTest && options.testWebsiteId ? options.testWebsiteId : signal.appID;

  const properties = signal.payload === undefined ? {} : signal.payload;
  if (!isRecord(properties) || Object.values(properties).some(v => typeof v !== 'string')) {
    throw new Error('Invalid signal payload');
  }
  const props = properties as Record<string, string>;
  const data: Record<string, string | number> = Object.create(null);
  for (const [key, raw] of Object.entries(props)) {
    const sdkDefault = defaultSdkKeys.has(key);
    const allowed = options.allowedKeys?.size
      ? options.allowedKeys.has(key)
      : !key.startsWith('TelemetryDeck.') ||
        sdkDefault ||
        (signal.type === 'TelemetryDeck.Error.occurred' && key === 'TelemetryDeck.Error.id');
    if (!allowed) continue;
    const value = sdkDefault && key.startsWith('TelemetryDeck.Accessibility.') ? raw.trim() : raw;
    if (!sdkDefault || validSdkValue(key, value)) data[key] = value;
  }
  if (signal.floatValue !== undefined) {
    if (typeof signal.floatValue !== 'number' || !Number.isFinite(signal.floatValue)) {
      throw new Error('Invalid floatValue');
    }
    data.floatValue = signal.floatValue;
  }

  // The SDK sends a salted SHA-256 digest, not a raw ID. send truncates id to
  // FIELD_LENGTH.distinctId and owns session/visit resolution; don't use sessionID.
  const id = signal.clientUser;
  if (id !== undefined && (typeof id !== 'string' || !/^[0-9a-f]{64}$/i.test(id))) {
    throw new Error('Invalid clientUser');
  }

  const model = props['TelemetryDeck.Device.modelName'] ?? props.modelName;
  const appVersion = props['TelemetryDeck.AppInfo.version'] ?? props.appVersion;
  const osName = props['TelemetryDeck.Device.operatingSystem'] ?? props.operatingSystem;
  const isMac = osName?.toLowerCase().startsWith('mac') || model?.startsWith('Mac');
  const isAndroid = osName?.toLowerCase().startsWith('android');
  const device = isMac ? 'desktop' : model?.startsWith('iPad') ? 'tablet' : 'mobile';
  const version =
    props['TelemetryDeck.Device.systemMajorMinorVersion'] ?? props.majorMinorSystemVersion;
  // Swift's systemMajorMinorVersion already includes the platform ("iOS 17.4").
  const majorMinor = version?.match(/\d+(?:\.\d+)?$/)?.[0];
  const os = [osName, majorMinor].filter(Boolean).join(' ');
  const systemVersion = props['TelemetryDeck.Device.systemVersion'] ?? props.systemVersion;
  const agentVersion = systemVersion?.match(/\d+(?:\.\d+){0,2}$/)?.[0] ?? majorMinor ?? '17.0';
  const agentDevice = device === 'tablet' ? 'iPad; CPU OS' : 'iPhone; CPU iPhone OS';
  // Use Safari/Chrome UA shapes rather than the SDK's CFNetwork/OkHttp agent. send still
  // owns fingerprinting, bot filtering and the original forwarded-IP / geo headers.
  const userAgent = isMac
    ? `Mozilla/5.0 (Macintosh; Intel Mac OS X ${agentVersion.replaceAll('.', '_')}) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${majorMinor ?? agentVersion} Safari/605.1.15`
    : isAndroid
      ? `Mozilla/5.0 (Linux; Android ${agentVersion}; ${model || 'Pixel'}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36`
      : `Mozilla/5.0 (${agentDevice} ${agentVersion.replaceAll('.', '_')} like Mac OS X) ` +
        `AppleWebKit/605.1.15 (KHTML, like Gecko) Version/${majorMinor ?? agentVersion} ` +
        'Mobile/15E148 Safari/604.1';
  const width = dimension(props['TelemetryDeck.Device.screenResolutionWidth']);
  const height = dimension(props['TelemetryDeck.Device.screenResolutionHeight']);
  const nav = signal.type === 'TelemetryDeck.Navigation.pathChanged';
  const destination = nav ? props['TelemetryDeck.Navigation.destinationPath'] : '';
  const browserOrigin =
    options.browserOrigin !== undefined ? new URL(options.browserOrigin) : undefined;
  if (browserOrigin && !['http:', 'https:'].includes(browserOrigin.protocol)) {
    throw new Error('Invalid browser origin');
  }
  return {
    type: 'event',
    payload: {
      website: website.toLowerCase(),
      hostname:
        browserOrigin?.hostname ||
        options.hostname ||
        (isMac ? 'app.macos' : isAndroid ? 'app.android' : 'app.ios'),
      // Browser SDK clientUser can be regenerated on every reload. Use send's
      // rotating IP/real-UA anonymous identity instead; native IDs stay intact.
      id: browserOrigin ? undefined : id,
      timestamp: eventTimestamp(signal.receivedAt, now),
      userAgent: browserOrigin ? undefined : userAgent,
      browser: !browserOrigin && appVersion ? `App ${appVersion}` : undefined,
      os: browserOrigin ? undefined : os || undefined,
      device: browserOrigin ? undefined : device,
      screen: width && height ? `${width}x${height}` : undefined,
      language: props['TelemetryDeck.UserPreference.language'] ?? props.preferredLanguage,
      url: `/${(destination || '').replace(/^[\\/]+/, '')}`,
      name: nav ? undefined : signal.type,
      tag: isTest ? 'test' : undefined,
      data,
    },
  };
}

export async function ingestBatch(
  request: Request,
  send: (request: Request) => Promise<Response>,
  options: Options = {},
) {
  let batch: unknown;
  try {
    batch = await request.json();
  } catch {
    // Non-JSON and non-array bodies are both malformed SDK requests.
  }
  if (!Array.isArray(batch)) {
    return Response.json({ error: 'Expected a JSON array of signals.' }, { status: 400 });
  }

  const headers = new Headers(request.headers);
  // Forward the original network context, but not framing for the SDK batch body.
  for (const key of ['content-length', 'content-encoding', 'transfer-encoding']) {
    headers.delete(key);
  }
  headers.set('content-type', 'application/json');
  const url = new URL('/api/send', request.url);
  let accepted = 0;
  let rejected = 0;
  let dropped = 0;
  for (const signal of batch) {
    try {
      const body = mapSignal(signal, {
        ...options,
        browserOrigin: request.headers.get('origin') ?? undefined,
      });
      if (!body) {
        dropped++;
        continue;
      }
      const response = await send(
        new Request(url, { method: 'POST', headers, body: JSON.stringify(body) }),
      );
      if (response.ok) accepted++;
      else rejected++;
    } catch {
      rejected++;
    }
  }
  // The SDK retries/drops whole batches, not individual signals. Never replay
  // accepted siblings. No client IDs, event properties, or send tokens in logs.
  if (rejected) console.warn('TelemetryDeck rejected signals:', rejected, 'of', batch.length);
  return Response.json({ accepted, rejected, dropped });
}
