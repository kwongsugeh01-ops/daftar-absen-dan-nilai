import type { SchoolClass } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  handleDeleteClass,
  handleUpdateClass,
  requireAdminAuth,
} from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<Partial<SchoolClass>>(request);
    return handleUpdateClass(env, params.id, body);
  });
};

export const onRequestDelete: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleDeleteClass(env, params.id);
  });
};
