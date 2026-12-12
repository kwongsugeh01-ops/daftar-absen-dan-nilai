import type { BackupPayload } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  handleRestoreBackup,
  handleWipeAll,
  requireAdminAuth,
} from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const payload = await readCfJsonBody<Partial<BackupPayload>>(request);
    return handleRestoreBackup(env, payload);
  });
};

export const onRequestDelete: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const url = new URL(request.url);
    const includeSettings = url.searchParams.get('includeSettings') === 'true';
    return handleWipeAll(env, includeSettings);
  });
};
