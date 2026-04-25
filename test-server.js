const express = require('express');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
app.use(express.json());

// Database connection
const pool = new Pool({
    host: 'localhost',
    port: 5433,
    database: 'postgres',
    user: 'postgres',
    password: 'Betrue@12',  // Change this if your password is different
});

// Test database connection
pool.connect((err, client, release) => {
    if (err) {
        console.error('❌ Database connection failed:', err.message);
    } else {
        console.log('✅ Database connected successfully');
        release();
    }
});

// Ingest endpoint
app.post('/ingest', async (req, res) => {
    try {
        const log = req.body;
        console.log('📝 Received log:', log.level, log.message);
        
        const result = await pool.query(
            `INSERT INTO logs (level, message, resource_id, timestamp, trace_id, span_id, commit_hash, metadata)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
            [log.level, log.message, log.resourceId, log.timestamp, log.traceId, log.spanId, log.commit, JSON.stringify(log.metadata)]
        );
        
        res.status(202).json({ status: 'accepted', id: result.rows[0].id });
    } catch (err) {
        console.error('Ingest error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Query endpoint
app.get('/query', async (req, res) => {
    try {
        const { level, resourceId, search } = req.query;
        let query = 'SELECT * FROM logs WHERE 1=1';
        const params = [];
        let paramCount = 1;
        
        if (level) {
            query += ` AND level = $${paramCount++}`;
            params.push(level);
        }
        
        if (resourceId) {
            query += ` AND resource_id = $${paramCount++}`;
            params.push(resourceId);
        }
        
        if (search) {
            query += ` AND message ILIKE $${paramCount++}`;
            params.push(`%${search}%`);
        }
        
        query += ' ORDER BY timestamp DESC LIMIT 100';
        
        const result = await pool.query(query, params);
        res.json({ 
            total: result.rowCount,
            logs: result.rows 
        });
    } catch (err) {
        console.error('Query error:', err);
        res.status(500).json({ error: err.message });
    }
});

// Home page
app.get('/', (req, res) => {
    res.send(`
        <html>
            <head><style>
                body { font-family: Arial; margin: 40px; }
                input, button { padding: 10px; margin: 5px; }
            </style></head>
            <body>
                <h1>📝 Log Ingestor System</h1>
                <h3>✅ Server is running!</h3>
                
                <h2>Test Commands:</h2>
                <pre>
# Ingest a log:
curl -X POST http://localhost:3000/ingest \\
  -H "Content-Type: application/json" \\
  -d '{"level":"error","message":"Test log","resourceId":"server-123","timestamp":"2025-04-25T10:00:00Z","traceId":"abc","spanId":"123","commit":"abc123","metadata":{"parentResourceId":"server-456"}}'

# Query logs:
<a href="/query?level=error">View error logs</a>
<a href="/query?resourceId=server-123">View server-123 logs</a>
                </pre>
                
                <h2>Query Interface:</h2>
                <form action="/query" method="get">
                    <input name="level" placeholder="Level (error/info/warn)"/>
                    <input name="resourceId" placeholder="Resource ID"/>
                    <input name="search" placeholder="Search in message..."/>
                    <button type="submit">Search</button>
                </form>
            </body>
        </html>
    `);
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 Ingest: POST http://localhost:${PORT}/ingest`);
    console.log(`🔍 Query: GET http://localhost:${PORT}/query?level=error`);
});