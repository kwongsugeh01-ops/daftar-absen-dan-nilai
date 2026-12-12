import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleParentLogin } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{ nis?: string; credential?: string }>(request);
    return handleParentLogin(env, body);
  });
};
