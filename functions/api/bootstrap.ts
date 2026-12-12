import type { PagesFunction } from '../../src/types/cloudflare-d1';
import { handleBootstrap, requireAdminAuth } from '../../src/server/siasApiCore';
import { runCfHandler } from '../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleBootstrap(env);
  });
};
