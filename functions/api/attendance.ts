import type { AttendanceStatus } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  handleDeleteAttendance,
  handleGetAttendance,
  handlePutAttendance,
  requireAdminAuth,
} from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const url = new URL(request.url);
    const date = url.searchParams.get('date');
    const classId = url.searchParams.get('classId');
    return handleGetAttendance(env, date, classId);
  });
};

export const onRequestPut: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<{
      date?: string;
      classId?: number;
      records?: Array<{
        studentId: number;
        status: AttendanceStatus;
        notes?: string;
        source?: string;
        parentLeaveId?: number;
        updatedAt?: string;
      }>;
    }>(request);
    return handlePutAttendance(env, body);
  });
};

export const onRequestDelete: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const url = new URL(request.url);
    let date = url.searchParams.get('date') ?? '';
    let classId: number | string = url.searchParams.get('classId') ?? '';

    if ((!date || !classId) && request.headers.get('content-type')?.includes('application/json')) {
      const body = await readCfJsonBody<{ date?: string; classId?: number }>(request);
      date = body.date ?? date;
      classId = body.classId ?? classId;
    }

    return handleDeleteAttendance(env, date, classId);
  });
};
