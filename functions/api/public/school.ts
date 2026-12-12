import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleGetPublicSchool } from '../../../src/server/siasApiCore';
import { runCfHandler } from '../../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env }) => {
  return runCfHandler(() => handleGetPublicSchool(env));
};
