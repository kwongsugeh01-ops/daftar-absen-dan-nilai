import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import type { BackupPayload } from '../../../src/types/academic';
import { handleOnboardingRestore } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<Partial<BackupPayload>>(request);
    return handleOnboardingRestore(env, body);
  });
};
