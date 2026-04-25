// HTTP server (port 3000)
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import { Pool } from 'pg';
import { BatchProcessor } from './ingest/batch-processor';
import { createIngestHandler } from './ingest/handler';
import { createQueryHandler } from './query/handler';

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Database connection
const dbPool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5433'),
    database: process.env.DB_NAME || 'logdb',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    max: 20, // Connection pool size
});

// Test database connection
dbPool.connect((err, client, release) => {
    if (err) {
        console.error('❌ Database connection failed:', err.message);
    } else {
        console.log('✅ Database connected successfully');
        release();
    }
});

// Initialize batch processor
const batchProcessor = new BatchProcessor(dbPool);

// Routes
app.post('/ingest', createIngestHandler(batchProcessor));
app.get('/query', createQueryHandler(dbPool));

// Simple HTML UI (minimal web interface)
app.get('/', (req, res) => {
    res.send(`
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; margin: 40px; }
                input { display: block; margin: 10px 0; padding: 8px; width: 300px; }
                button { padding: 10px 20px; background: #007bff; color: white; border: none; cursor: pointer; }
                button:hover { background: #0056b3; }
            </style>
        </head>
        <body>
            <h1>📝 Log Query Interface</h1>
            <form action="/query" method="get">
                <input name="search" placeholder="Full-text search..."/>
                <input name="level" placeholder="Level (error/info/debug/warn)"/>
                <input name="resourceId" placeholder="Resource ID"/>
                <input name="traceId" placeholder="Trace ID"/>
                <input name="startTime" placeholder="Start time (ISO 8601)"/>
                <input name="endTime" placeholder="End time (ISO 8601)"/>
                <button type="submit">Search Logs</button>
            </form>
            <hr/>
            <h3>Example Queries:</h3>
            <ul>
                <li><a href="/query?level=error">All error logs</a></li>
                <li><a href="/query?search=failed&level=error">Search for "failed" in error logs</a></li>
                <li><a href="/query?resourceId=server-1234">Logs for server-1234</a></li>
            </ul>
        </body>
        </html>
    `);
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
    console.log(`🚀 Log ingestor running on http://localhost:${PORT}`);
    console.log(`📊 Ingest endpoint: POST http://localhost:${PORT}/ingest`);
    console.log(`🔍 Query endpoint: GET http://localhost:${PORT}/query?level=error`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('Shutting down gracefully...');
    await batchProcessor.shutdown();
    await dbPool.end();
    server.close(() => {
        console.log('Server closed');
        process.exit(0);
    });
});