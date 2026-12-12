import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleAdminLogin } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{ username?: string; password?: string }>(request);
    return handleAdminLogin(env, body);
  });
};
