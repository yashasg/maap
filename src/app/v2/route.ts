import { POST as send } from '@/app/api/send/route';
import { collectionCors, unscopedCors } from '@/lib/collection-origin';
import { ingestBatch } from '@/lib/telemetrydeck';

export { collectionPreflight as OPTIONS } from '@/lib/collection-origin';

export async function POST(request: Request) {
  let approved = false;
  const response = await ingestBatch(
    request,
    async item => {
      const result = await send(item);
      approved ||= result.headers.has('Access-Control-Allow-Origin');
      return result;
    },
    {
      hostname: process.env.TD_HOSTNAME,
      testWebsiteId: process.env.TD_TEST_WEBSITE_ID,
      allowedKeys: new Set(
        process.env.TD_ALLOWED_KEYS?.split(',')
          .map(key => key.trim())
          .filter(Boolean),
      ),
    },
  );
  return response.status === 400
    ? unscopedCors(request, response)
    : collectionCors(request, response, approved);
}
