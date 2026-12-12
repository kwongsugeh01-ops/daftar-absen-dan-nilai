import type { GradeRecord } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleBulkGrades, requireAdminAuth } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<{ grades?: GradeRecord[] }>(request);
    return handleBulkGrades(env, body);
  });
};
