import type { AppSettings, GradeRecord } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  handleGetSettings,
  handlePutSettings,
  requireAdminAuth,
} from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleGetSettings(env);
  });
};

export const onRequestPut: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<
      { settings?: AppSettings; recalculatedGrades?: GradeRecord[] } | AppSettings
    >(request);
    return handlePutSettings(env, body);
  });
};
