import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  forbiddenResponse,
  jsonResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { browserOriginsSchema } from './schema';

const route = {
  path: '/api/websites/{websiteId}/browser-origins',
  audience: 'public',
  auth: 'bearer',
} as const;
const requestParams = { path: z.object({ websiteId: z.uuid() }) };
const responses = {
  '200': jsonResponse(browserOriginsSchema, 'Normalized browser origins.'),
  '400': badRequestResponse,
  '401': unauthorizedResponse,
  '403': forbiddenResponse,
};

export const operations = [
  defineOperation({
    ...route,
    method: 'get',
    operation: {
      operationId: 'getWebsiteBrowserOrigins',
      summary: 'List allowed browser origins (owner only)',
      tags: ['Websites'],
      requestParams,
      responses,
    },
  }),
  defineOperation({
    ...route,
    method: 'post',
    operation: {
      operationId: 'updateWebsiteBrowserOrigins',
      summary: 'Replace allowed browser origins (owner only)',
      description: 'An empty array removes all origins. The public app URL is unchanged.',
      tags: ['Websites'],
      requestParams,
      requestBody: {
        required: true,
        content: { 'application/json': { schema: browserOriginsSchema } },
      },
      responses,
    },
  }),
] as const;
