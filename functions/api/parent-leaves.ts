import type { PagesFunction } from '../../src/types/cloudflare-d1';
import type { AttendanceStatus } from '../../src/types/academic';
import {
  handleCreateParentLeave,
  handleGetParentLeaves,
  requireAdminAuth,
  requireAdminOrParentAuth,
} from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleGetParentLeaves(env);
  });
};

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    const body = await readCfJsonBody<{
      studentId?: number;
      classId?: number;
      status?: AttendanceStatus;
      startDate?: string;
      endDate?: string;
      reason?: string;
      parentName?: string;
      parentPhone?: string;
    }>(request);
    const auth = await requireAdminOrParentAuth(
      env,
      request.headers.get('authorization'),
      Number(body?.studentId)
    );
    const scopedStudentId = auth.role === 'parent' ? auth.studentId : undefined;
    return handleCreateParentLeave(env, body, scopedStudentId);
  }, 201);
};
