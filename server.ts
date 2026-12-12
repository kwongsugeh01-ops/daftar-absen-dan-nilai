import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { CloudflareEnv } from './src/types/cloudflare-d1.ts';
import {
  ApiHttpError,
  handleAdminLogin,
  handleBootstrap,
  handleBulkGrades,
  handleBulkStudents,
  handleChangeAdminCredentials,
  handleClaimAdmin,
  handleCreateClass,
  handleCreateGrade,
  handleCreateParentLeave,
  handleCreateStudent,
  handleDeleteAttendance,
  handleDeleteClass,
  handleDeleteGrade,
  handleDeleteParentLeave,
  handleDeleteStudent,
  handleGetAttendance,
  handleGetClasses,
  handleGetGrades,
  handleGetParentLeaves,
  handleGetParentPortalMe,
  handleGetPublicSchool,
  handleGetSettings,
  handleGetStudents,
  handleHealth,
  handleOnboardingRestore,
  handleOnboardingSetup,
  handleParentLogin,
  handlePutAttendance,
  handlePutSettings,
  handleRestoreBackup,
  handleUpdateClass,
  handleUpdateGrade,
  handleUpdateParentLeaveApproval,
  handleUpdateStudent,
  handleWipeAll,
  requireAdminAuth,
  requireAdminOrParentAuth,
} from './src/server/siasApiCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getNodeEnv(): CloudflareEnv {
  return {
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_D1_DATABASE_ID: process.env.CLOUDFLARE_D1_DATABASE_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    ADMIN_PASSCODE: process.env.ADMIN_PASSCODE,
    ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
  };
}

function sendError(res: Response, err: unknown): void {
  if (err instanceof ApiHttpError) {
    res.status(err.status).json({ ok: false, error: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Terjadi kesalahan pada server.';
  res.status(500).json({ ok: false, error: message });
}

async function startServer(): Promise<void> {
  const app = express();
  const port = Number(process.env.PORT || 3000);

  app.use(express.json({ limit: '10mb' }));

  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', async (_req: Request, res: Response) => {
    const result = await handleHealth(getNodeEnv());
    res.status(result.status).json(result.body);
  });

  app.get('/api/public/school', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetPublicSchool(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/onboarding', async (req: Request, res: Response) => {
    try {
      const data = await handleOnboardingSetup(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/onboarding/restore', async (req: Request, res: Response) => {
    try {
      const data = await handleOnboardingRestore(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/admin-auth/claim', async (req: Request, res: Response) => {
    try {
      const data = await handleClaimAdmin(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/admin-auth/login', async (req: Request, res: Response) => {
    try {
      const data = await handleAdminLogin(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/admin-auth/change-credentials', async (req: Request, res: Response) => {
    try {
      const data = await handleChangeAdminCredentials(
        getNodeEnv(),
        req.headers.authorization,
        req.body
      );
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/bootstrap', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleBootstrap(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/settings', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleGetSettings(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handlePutSettings(env, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/classes', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleGetClasses(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/classes', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleCreateClass(env, req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/classes/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleUpdateClass(env, req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/classes/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleDeleteClass(env, req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/students', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleGetStudents(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/students', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleCreateStudent(env, req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/students/bulk', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleBulkStudents(env, req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/students/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleUpdateStudent(env, req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/students/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleDeleteStudent(env, req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/attendance', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const date = typeof req.query.date === 'string' ? req.query.date : null;
      const classId = typeof req.query.classId === 'string' ? req.query.classId : null;
      const data = await handleGetAttendance(env, date, classId);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/attendance', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handlePutAttendance(env, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/attendance', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const date =
        (typeof req.query.date === 'string' ? req.query.date : '') ||
        (req.body?.date ?? '');
      const classId =
        (typeof req.query.classId === 'string' ? req.query.classId : '') ||
        (req.body?.classId ?? 0);
      const data = await handleDeleteAttendance(env, String(date), classId);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/grades', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleGetGrades(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/grades', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleCreateGrade(env, req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/grades/bulk', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleBulkGrades(env, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/grades/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleUpdateGrade(env, req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/grades/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleDeleteGrade(env, req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/backup', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleRestoreBackup(env, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/backup', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const includeSettings = req.query.includeSettings === 'true';
      const data = await handleWipeAll(env, includeSettings);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/parent-auth/login', async (req: Request, res: Response) => {
    try {
      const data = await handleParentLogin(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/parent-portal/me', async (req: Request, res: Response) => {
    try {
      const data = await handleGetParentPortalMe(getNodeEnv(), req.headers.authorization);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/parent-leaves', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleGetParentLeaves(env);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/parent-leaves', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      const auth = await requireAdminOrParentAuth(
        env,
        req.headers.authorization,
        Number(req.body?.studentId)
      );
      const scopedStudentId = auth.role === 'parent' ? auth.studentId : undefined;
      const data = await handleCreateParentLeave(env, req.body, scopedStudentId);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/parent-leaves/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleUpdateParentLeaveApproval(env, req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/parent-leaves/:id', async (req: Request, res: Response) => {
    try {
      const env = getNodeEnv();
      await requireAdminAuth(env, req.headers.authorization);
      const data = await handleDeleteParentLeave(env, req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`SIAS server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SIAS server:', err);
  process.exit(1);
});
