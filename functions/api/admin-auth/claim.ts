import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleClaimAdmin } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{ username?: string; password?: string }>(request);
    return handleClaimAdmin(env, body);
  });
};
