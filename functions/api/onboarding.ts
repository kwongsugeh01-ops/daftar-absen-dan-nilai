import type { PagesFunction } from '../../src/types/cloudflare-d1';
import type { SchoolLevel } from '../../src/types/academic';
import { handleOnboardingSetup } from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{
      schoolName?: string;
      schoolLevel?: SchoolLevel;
      schoolAddress?: string;
      subjects?: string[];
    }>(request);
    return handleOnboardingSetup(env, body);
  });
};
