import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import { handleChangeAdminCredentials } from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    }>(request);
    return handleChangeAdminCredentials(env, request.headers.get('authorization'), body);
  });
};
