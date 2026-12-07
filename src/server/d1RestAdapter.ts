import type {
  CloudflareEnv,
  D1Database,
  D1PreparedStatement,
  D1Result,
  D1ResultMeta,
} from '../types/cloudflare-d1.ts';

export type D1ConnectionSource = 'binding' | 'secret-api' | 'none';

interface CloudflareD1ApiPayload<T = unknown> {
  success: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  messages?: Array<{ code?: number; message?: string }>;
  result?: Array<{
    results?: T[];
    success?: boolean;
    meta?: D1ResultMeta;
  }>;
}

const VALID_CF_ID_REGEX = /^[a-zA-Z0-9_-]{16,64}$/;

function isConfiguredSecret(val: string | undefined): val is string {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('MY_') ||
    trimmed.startsWith('REPLACE_') ||
    trimmed.startsWith('YOUR_')
  ) {
    return false;
  }
  return true;
}

export function hasD1RestSecrets(env: CloudflareEnv): boolean {
  return (
    isConfiguredSecret(env.CLOUDFLARE_ACCOUNT_ID) &&
    isConfiguredSecret(env.CLOUDFLARE_D1_DATABASE_ID) &&
    isConfiguredSecret(env.CLOUDFLARE_API_TOKEN)
  );
}

export function getD1ConnectionSource(env: CloudflareEnv): D1ConnectionSource {
  if (env?.DB) return 'binding';
  if (hasD1RestSecrets(env)) return 'secret-api';
  return 'none';
}

function normalizeSqlParam(value: unknown): string | number | boolean | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  return String(value);
}

export interface D1RestStatementInternal {
  sql: string;
  params: Array<string | number | boolean | null>;
}

export function createD1RestClient(config: {
  accountId: string;
  databaseId: string;
  apiToken: string;
}): D1Database {
  const accountId = config.accountId.trim();
  const databaseId = config.databaseId.trim();
  const apiToken = config.apiToken.trim();

  if (!VALID_CF_ID_REGEX.test(accountId)) {
    throw new Error('Format CLOUDFLARE_ACCOUNT_ID tidak valid.');
  }
  if (!VALID_CF_ID_REGEX.test(databaseId)) {
    throw new Error('Format CLOUDFLARE_D1_DATABASE_ID tidak valid.');
  }
  if (!apiToken) {
    throw new Error('CLOUDFLARE_API_TOKEN tidak boleh kosong.');
  }

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(
    accountId
  )}/d1/database/${encodeURIComponent(databaseId)}/query`;

  async function executeQuery<T = unknown>(
    sql: string,
    params?: Array<string | number | boolean | null>
  ): Promise<D1Result<T>> {
    const bodyPayload: { sql: string; params?: Array<string | number | boolean | null> } = {
      sql,
    };
    if (params && params.length > 0) {
      bodyPayload.params = params;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(bodyPayload),
    });

    const data = (await res.json()) as CloudflareD1ApiPayload<T>;
    if (!res.ok || !data?.success) {
      const apiMsg =
        data?.errors?.map((e) => e.message).filter(Boolean).join('; ') ||
        `Cloudflare D1 API error (HTTP ${res.status})`;
      throw new Error(apiMsg);
    }

    const firstResult = data.result?.[0];
    return {
      results: (firstResult?.results ?? []) as T[],
      success: firstResult?.success ?? true,
      meta: firstResult?.meta ?? {},
    };
  }

  class RestPreparedStatement implements D1PreparedStatement {
    public readonly sql: string;
    public readonly params: Array<string | number | boolean | null>;

    constructor(sql: string, params: Array<string | number | boolean | null> = []) {
      this.sql = sql;
      this.params = params;
    }

    bind(...values: unknown[]): D1PreparedStatement {
      return new RestPreparedStatement(
        this.sql,
        values.map((v) => normalizeSqlParam(v))
      );
    }

    async first<T = unknown>(colName?: string): Promise<T | null> {
      const res = await executeQuery<Record<string, unknown>>(this.sql, this.params);
      if (!res.results || res.results.length === 0) {
        return null;
      }
      const row = res.results[0];
      if (colName !== undefined) {
        return (row[colName] ?? null) as T | null;
      }
      return row as unknown as T;
    }

    async run<T = unknown>(): Promise<D1Result<T>> {
      return executeQuery<T>(this.sql, this.params);
    }

    async all<T = unknown>(): Promise<D1Result<T>> {
      return executeQuery<T>(this.sql, this.params);
    }

    async raw<T = unknown>(): Promise<T[]> {
      const res = await executeQuery<Record<string, unknown>>(this.sql, this.params);
      return (res.results ?? []).map((row) => Object.values(row) as unknown as T);
    }
  }

  return {
    prepare(query: string): D1PreparedStatement {
      return new RestPreparedStatement(query);
    },

    async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const results: D1Result<T>[] = [];
      for (const stmt of statements) {
        const internal = stmt as unknown as RestPreparedStatement;
        const res = await executeQuery<T>(internal.sql, internal.params);
        results.push(res);
      }
      return results;
    },

    async exec(query: string): Promise<{ count: number; duration: number }> {
      const res = await executeQuery(query);
      return {
        count: res.results.length,
        duration: Number(res.meta?.duration ?? 0),
      };
    },
  };
}

const cachedRestClients = new Map<string, D1Database>();
const restClientInstances = new WeakSet<D1Database>();

export function isD1RestDatabase(db: D1Database): boolean {
  return restClientInstances.has(db);
}

export function resolveD1Database(env: CloudflareEnv): D1Database | null {
  if (env?.DB) {
    return env.DB;
  }

  if (hasD1RestSecrets(env)) {
    const accountId = env.CLOUDFLARE_ACCOUNT_ID!.trim();
    const databaseId = env.CLOUDFLARE_D1_DATABASE_ID!.trim();
    const apiToken = env.CLOUDFLARE_API_TOKEN!.trim();
    const cacheKey = `${accountId}:${databaseId}:${apiToken.slice(-8)}`;
    let client = cachedRestClients.get(cacheKey);
    if (!client) {
      client = createD1RestClient({ accountId, databaseId, apiToken });
      cachedRestClients.set(cacheKey, client);
      restClientInstances.add(client);
    }
    return client;
  }

  return null;
}
