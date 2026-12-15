import { z } from 'zod';
import * as send from '@/app/api/send/route';
import { collectionCors, unscopedCors } from '@/lib/collection-origin';
import { parseRequest } from '@/lib/request';
import { json, serverError } from '@/lib/response';
import { anyObjectParam } from '@/lib/schema';

const schema = z.array(anyObjectParam).max(500);

export { collectionPreflight as OPTIONS } from '@/lib/collection-origin';

export async function POST(request: Request) {
  try {
    const { body, error } = await parseRequest(request, schema, { skipAuth: true });

    if (error) {
      return unscopedCors(request, error());
    }

    const errors = [];

    let index = 0;
    let cache = null;
    let approved = false;
    for (const data of body) {
      // Recreate a fresh Request since `new Request(request)` will have the following error:
      // > Cannot read private member #state from an object whose class did not declare it

      // Copy headers we received, ensure JSON content type, and avoid conflicting content-length
      const headers = new Headers(request.headers);
      headers.set('content-type', 'application/json');
      headers.delete('content-length');

      const newRequest = new Request(request.url, {
        method: 'POST',
        headers,
        body: JSON.stringify(data),
      });

      const response = await send.POST(newRequest);
      const responseJson = await response.json();

      if (!response.ok) {
        errors.push({ index, response: responseJson });
      } else {
        approved ||= response.headers.has('Access-Control-Allow-Origin');
        cache ??= responseJson.cache;
      }

      index++;
    }

    return collectionCors(
      request,
      json({
        size: body.length,
        processed: body.length - errors.length,
        errors: errors.length,
        details: errors,
        cache,
      }),
      approved,
    );
  } catch (e) {
    return collectionCors(request, serverError(e));
  }
}
