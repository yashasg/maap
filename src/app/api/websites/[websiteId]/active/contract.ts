import { defineOperation } from '@/openapi/operation';
import { jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { websiteIdPathSchema } from '../../response-schema';
import { activeVisitorsSchema } from '../analytics-schema';

const getWebsiteActiveOperation = defineOperation({
  method: 'get',
  path: '/api/websites/{websiteId}/active',
  audience: 'public',
  auth: 'bearer-or-share',
  operation: {
    operationId: 'getWebsiteActive',
    summary: 'Get current active visitors',
    description:
      'Counts visitors with a matching event in the last five minutes. Numbered event property filters (for example, `epf0=1.eq.platform.iOS`) apply together on each event.',
    tags: ['Websites'],
    requestParams: {
      path: websiteIdPathSchema,
    },
    responses: {
      '200': jsonResponse(activeVisitorsSchema, 'Active visitor count.'),
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getWebsiteActiveOperation] as const;
