import { z } from 'zod';

export const browserOriginsSchema = z.strictObject({
  origins: z
    .array(z.string())
    .describe(
      'Distinct HTTP(S) origins, without credentials, paths, queries, fragments or wildcards.',
    ),
});
