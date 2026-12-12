import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { CloudflareEnv } from './src/types/cloudflare-d1.ts';
import {
  ApiHttpError,
  handleBootstrap,
  handleBulkGrades,
  handleBulkStudents,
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
  handleGetSettings,
  handleGetStudents,
  handleHealth,
  handleParentLogin,
  handlePutAttendance,
  handlePutSettings,
  handleRestoreBackup,
  handleUpdateClass,
  handleUpdateGrade,
  handleUpdateParentLeaveApproval,
  handleUpdateStudent,
  handleWipeAll,
} from './src/server/siasApiCore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getNodeEnv(): CloudflareEnv {
  return {
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
    CLOUDFLARE_D1_DATABASE_ID: process.env.CLOUDFLARE_D1_DATABASE_ID,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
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

  app.get('/api/bootstrap', async (_req: Request, res: Response) => {
    try {
      const data = await handleBootstrap(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/settings', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetSettings(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/settings', async (req: Request, res: Response) => {
    try {
      const data = await handlePutSettings(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/classes', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetClasses(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/classes', async (req: Request, res: Response) => {
    try {
      const data = await handleCreateClass(getNodeEnv(), req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/classes/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleUpdateClass(getNodeEnv(), req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/classes/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleDeleteClass(getNodeEnv(), req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/students', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetStudents(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/students', async (req: Request, res: Response) => {
    try {
      const data = await handleCreateStudent(getNodeEnv(), req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/students/bulk', async (req: Request, res: Response) => {
    try {
      const data = await handleBulkStudents(getNodeEnv(), req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/students/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleUpdateStudent(getNodeEnv(), req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/students/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleDeleteStudent(getNodeEnv(), req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/attendance', async (req: Request, res: Response) => {
    try {
      const date = typeof req.query.date === 'string' ? req.query.date : null;
      const classId = typeof req.query.classId === 'string' ? req.query.classId : null;
      const data = await handleGetAttendance(getNodeEnv(), date, classId);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/attendance', async (req: Request, res: Response) => {
    try {
      const data = await handlePutAttendance(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/attendance', async (req: Request, res: Response) => {
    try {
      const date =
        (typeof req.query.date === 'string' ? req.query.date : '') ||
        (req.body?.date ?? '');
      const classId =
        (typeof req.query.classId === 'string' ? req.query.classId : '') ||
        (req.body?.classId ?? 0);
      const data = await handleDeleteAttendance(getNodeEnv(), String(date), classId);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.get('/api/grades', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetGrades(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/grades', async (req: Request, res: Response) => {
    try {
      const data = await handleCreateGrade(getNodeEnv(), req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/grades/bulk', async (req: Request, res: Response) => {
    try {
      const data = await handleBulkGrades(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/grades/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleUpdateGrade(getNodeEnv(), req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/grades/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleDeleteGrade(getNodeEnv(), req.params.id);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/backup', async (req: Request, res: Response) => {
    try {
      const data = await handleRestoreBackup(getNodeEnv(), req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/backup', async (req: Request, res: Response) => {
    try {
      const includeSettings = req.query.includeSettings === 'true';
      const data = await handleWipeAll(getNodeEnv(), includeSettings);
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

  app.get('/api/parent-leaves', async (_req: Request, res: Response) => {
    try {
      const data = await handleGetParentLeaves(getNodeEnv());
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.post('/api/parent-leaves', async (req: Request, res: Response) => {
    try {
      const data = await handleCreateParentLeave(getNodeEnv(), req.body);
      res.status(201).json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.put('/api/parent-leaves/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleUpdateParentLeaveApproval(getNodeEnv(), req.params.id, req.body);
      res.json(data);
    } catch (err) {
      sendError(res, err);
    }
  });

  app.delete('/api/parent-leaves/:id', async (req: Request, res: Response) => {
    try {
      const data = await handleDeleteParentLeave(getNodeEnv(), req.params.id);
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
