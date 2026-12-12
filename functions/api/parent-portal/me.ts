import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleGetParentPortalMe } from '../../../src/server/siasApiCore';
import { runCfHandler } from '../../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(() => handleGetParentPortalMe(env, request.headers.get('authorization')));
};
