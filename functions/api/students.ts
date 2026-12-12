import type { Student } from '../../src/types/academic';
import type { PagesFunction } from '../../src/types/cloudflare-d1';
import {
  handleCreateStudent,
  handleGetStudents,
  requireAdminAuth,
} from '../../src/server/siasApiCore';
import { readCfJsonBody, runCfHandler } from '../_lib/cfAdapter';

export const onRequestGet: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    return handleGetStudents(env);
  });
};

export const onRequestPost: PagesFunction = async ({ env, request }) => {
  return runCfHandler(async () => {
    await requireAdminAuth(env, request.headers.get('authorization'));
    const body = await readCfJsonBody<Partial<Student>>(request);
    return handleCreateStudent(env, body);
  }, 201);
};
