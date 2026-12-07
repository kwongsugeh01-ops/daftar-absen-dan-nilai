import type { PagesFunction } from '../../src/types/cloudflare-d1';
import { handleHealth } from '../../src/server/siasApiCore';
import { jsonResponse } from '../_lib/d1Helpers';

export const onRequestGet: PagesFunction = async ({ env }) => {
  const result = await handleHealth(env);
  return jsonResponse(result.body, result.status);
};
