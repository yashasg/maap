import { z } from 'zod';
import type { Prisma } from '@/generated/prisma/client';
import { normalizeBrowserOrigin } from '@/lib/browser-origin';
import { ROLES, SHARE_CONTEXT_HEADER, SHARE_TOKEN_HEADER } from '@/lib/constants';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, forbidden, json, unauthorized } from '@/lib/response';
import { canUpdateWebsite } from '@/permissions';
import { browserOriginsSchema } from './schema';

type Context = { params: Promise<{ websiteId: string }> };

async function browserOrigins(request: Request, { params }: Context, replace: boolean) {
  const { auth, body, error } = await parseRequest(
    request,
    replace ? browserOriginsSchema : undefined,
  );
  if (error) return error();
  const { websiteId } = await params;
  if (!z.uuid().safeParse(websiteId).success) return badRequest();
  if (
    !auth.user ||
    request.headers.has(SHARE_TOKEN_HEADER) ||
    request.headers.has(SHARE_CONTEXT_HEADER) ||
    !(await canUpdateWebsite(auth, websiteId))
  ) {
    return unauthorized();
  }

  const origins = new Set<string>();
  if (replace) {
    for (const value of body.origins) {
      const origin = normalizeBrowserOrigin(value);
      if (!origin || origins.has(origin)) return badRequest();
      origins.add(origin);
    }
  }

  const saved = await prisma.transaction(async (tx: Prisma.TransactionClient) => {
    // Lock the property even for an empty list so concurrent replacements cannot merge.
    const owners = await tx.$queryRaw<{ website_id: string }[]>`
      SELECT w.website_id FROM website w
      WHERE w.website_id = ${websiteId}::uuid AND w.deleted_at IS NULL
        AND ((w.team_id IS NULL AND w.user_id = ${auth.user.id}::uuid) OR EXISTS (
          SELECT 1 FROM team t JOIN team_user tu ON tu.team_id = t.team_id
          WHERE t.team_id = w.team_id AND t.deleted_at IS NULL
            AND tu.user_id = ${auth.user.id}::uuid AND tu.role = ${ROLES.teamOwner}
        ))
      FOR UPDATE`;
    if (!owners.length) return null;

    if (replace) {
      await tx.websiteBrowserOrigin.deleteMany({ where: { websiteId } });
      if (origins.size) {
        await tx.websiteBrowserOrigin.createMany({
          data: Array.from(origins, origin => ({ websiteId, origin })),
        });
      }
    }
    const rows = await tx.websiteBrowserOrigin.findMany({
      where: { websiteId },
      select: { origin: true },
      orderBy: { origin: 'asc' },
    });
    return rows.map(row => row.origin);
  });
  return saved ? json({ origins: saved }) : forbidden();
}

export function GET(request: Request, context: Context) {
  return browserOrigins(request, context, false);
}

export function POST(request: Request, context: Context) {
  return browserOrigins(request, context, true);
}
