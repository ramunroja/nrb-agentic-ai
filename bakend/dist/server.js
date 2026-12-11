import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import { z } from 'zod';
import multer from 'multer';
import { mkdirSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { db, testDatabaseConnection } from './config/database.js';
import authRoutes from './routers/auth.routes.js';
import usersRoutes from './routers/users.routes.js';
dotenv.config();
const app = express();
const PORT = Number(process.env.PORT || 5000);
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const MODEL = process.env.OLLAMA_MODEL || 'llama3.2:1b';
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || 'http://localhost:4200';
const uploadDir = resolve(process.cwd(), 'uploads');
mkdirSync(uploadDir, { recursive: true });
// --------------------------------------------------
// GLOBAL MIDDLEWARE
// --------------------------------------------------
app.use(cors({
    origin: FRONTEND_ORIGIN,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use((req, res, next) => {
    if (req.path === '/api/auth/me') {
        console.log('ME API REQUEST:', new Date().toISOString());
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }
    next();
});
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
// --------------------------------------------------
// ROUTES
// --------------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
// Uploaded files
app.use('/uploads', express.static(uploadDir));
// --------------------------------------------------
// VALIDATION
// --------------------------------------------------
const chatSchema = z.object({
    message: z.string().trim().min(1).max(4000)
});
// --------------------------------------------------
// FILE UPLOAD
// --------------------------------------------------
const allowedMimeTypes = new Set([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf'
]);
const storage = multer.diskStorage({
    destination: (_req, _file, callback) => {
        callback(null, uploadDir);
    },
    filename: (_req, file, callback) => {
        const extension = extname(file.originalname).toLowerCase();
        callback(null, `${randomUUID()}${extension}`);
    }
});
const upload = multer({
    storage,
    limits: {
        fileSize: 10 * 1024 * 1024,
        files: 1
    },
    fileFilter: (_req, file, callback) => {
        if (!allowedMimeTypes.has(file.mimetype)) {
            callback(new Error('Only JPG, PNG, GIF, WEBP and PDF files are allowed.'));
            return;
        }
        callback(null, true);
    }
});
// --------------------------------------------------
// HEALTH
// --------------------------------------------------
app.get('/health', (_req, res) => {
    res.json({
        status: 'success',
        application: 'NRB Agentic AI',
        message: 'Backend is running'
    });
});
// --------------------------------------------------
// DATABASE STATUS
// --------------------------------------------------
app.get('/api/db/status', async (_req, res) => {
    try {
        const [rows] = await db.query('SELECT DATABASE() AS databaseName, VERSION() AS version');
        res.json({
            connected: true,
            database: rows
        });
    }
    catch (error) {
        console.error('Database status failed:', error);
        res.status(503).json({
            connected: false,
            message: 'MySQL is not available'
        });
    }
});
// --------------------------------------------------
// OLLAMA STATUS
// --------------------------------------------------
// app.get('/api/ai/status', async (_req: Request, res: Response) => {
//   try {
//     const response = await fetch(`${OLLAMA_URL}/api/tags`);
//     if (!response.ok) {
//       throw new Error('Ollama unavailable');
//     }
//     const data = await response.json() as {
//       models?: Array<{ name: string }>;
//     };
//     res.json({
//       connected: true,
//       model: MODEL,
//       installedModels: data.models?.map(model => model.name) ?? []
//     });
//   } catch (error) {
//     console.error('Ollama status check failed:', error);
//     res.status(503).json({
//       connected: false,
//       message: 'Ollama is not available'
//     });
//   }
// });
process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2:1b';
app.get('/api/ai/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    try {
        const response = await fetch(`${OLLAMA_URL}/api/tags`);
        if (!response.ok) {
            return res.status(503).json({
                connected: false,
                model: OLLAMA_MODEL,
                installedModels: []
            });
        }
        const data = await response.json();
        return res.status(200).json({
            connected: true,
            model: OLLAMA_MODEL,
            installedModels: (data.models ?? []).map(model => model.name)
        });
    }
    catch (error) {
        console.error('Ollama status error:', error);
        return res.status(503).json({
            connected: false,
            model: OLLAMA_MODEL,
            installedModels: []
        });
    }
});
// --------------------------------------------------
// FILE UPLOAD
// --------------------------------------------------
app.post('/api/uploads', (req, res) => {
    upload.single('file')(req, res, (error) => {
        if (error) {
            const message = error instanceof Error
                ? error.message
                : 'File upload failed';
            return res.status(400).json({
                success: false,
                message
            });
        }
        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please select a file.'
            });
        }
        const fileUrl = `/uploads/${req.file.filename}`;
        return res.status(201).json({
            success: true,
            attachment: {
                originalName: req.file.originalname,
                fileName: req.file.filename,
                mimeType: req.file.mimetype,
                size: req.file.size,
                url: fileUrl,
                absoluteUrl: `${req.protocol}://${req.get('host')}${fileUrl}`
            }
        });
    });
});
// --------------------------------------------------
// OLLAMA CHAT
// --------------------------------------------------
app.post('/api/chat', async (req, res) => {
    const validation = chatSchema.safeParse(req.body);
    if (!validation.success) {
        return res.status(400).json({
            message: 'Invalid request',
            errors: validation.error.flatten()
        });
    }
    try {
        const response = await fetch(`${OLLAMA_URL}/api/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                model: MODEL,
                messages: [
                    {
                        role: 'system',
                        content: 'You are a helpful enterprise AI assistant. Give clear and accurate answers.'
                    },
                    {
                        role: 'user',
                        content: validation.data.message
                    }
                ],
                stream: false,
                keep_alive: '5m',
                options: {
                    temperature: 0.3,
                    num_ctx: 2048
                }
            }),
            signal: AbortSignal.timeout(120000)
        });
        if (!response.ok) {
            throw new Error(`Ollama returned HTTP ${response.status}`);
        }
        const result = await response.json();
        return res.json({
            success: true,
            model: result.model || MODEL,
            answer: result.message?.content || '',
            timestamp: new Date().toISOString()
        });
    }
    catch (error) {
        console.error('AI request failed:', error);
        return res.status(502).json({
            success: false,
            message: 'AI service failed. Check that Ollama is running and the model is installed.'
        });
    }
});
// --------------------------------------------------
// START SERVER
// --------------------------------------------------
async function startServer() {
    try {
        await testDatabaseConnection();
        app.listen(PORT, () => {
            console.log(`NRB AI Backend running: http://localhost:${PORT}`);
            console.log(`Frontend origin: ${FRONTEND_ORIGIN}`);
            console.log(`Uploads directory: ${uploadDir}`);
        });
    }
    catch (error) {
        console.error('MySQL connection failed:', error);
        process.exit(1);
    }
}
startServer();
