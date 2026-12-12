import type { GradeRecord } from '../../../src/types/academic';
import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  handleDeleteGrade,
  handleUpdateGrade,
  requireAdminAuth,
} from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<Partial<GradeRecord>>(request);
    return handleUpdateGrade(env, params.id, body);
  });
};

export const onRequestDelete: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleDeleteGrade(env, params.id);
  });
};
