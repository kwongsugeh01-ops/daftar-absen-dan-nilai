import type { PagesFunction } from '../../../src/types/cloudflare-d1';
import {
  handleDeleteParentLeave,
  handleUpdateParentLeaveApproval,
  requireAdminAuth,
} from '../../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../../_lib/cfAdapter';

export const onRequestPut: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<{ approvalStatus?: string }>(request);
    return handleUpdateParentLeaveApproval(env, params.id, body);
  });
};

export const onRequestDelete: PagesFunction = async ({ env, params, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleDeleteParentLeave(env, params.id);
  });
};
