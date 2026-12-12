import { ApiHttpError } from '../../src/server/siasApiCore';
import { errorResponse, jsonResponse } from './d1Helpers';

export async function runCfHandler(
  handler: () => Promise<unknown>,
  successStatus = 200
): Promise<Response> {
  try {
    const data = await handler();
    return jsonResponse(data, successStatus);
  } catch (err) {
    if (err instanceof ApiHttpError) {
      return errorResponse(err.message, err.status);
    }
    return errorResponse(
      err instanceof Error ? err.message : 'Terjadi kesalahan pada server Cloudflare D1.',
      500
    );
  }
}

export async function readCfJsonBody<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ApiHttpError('Format body JSON tidak valid.', 400);
  }
}
