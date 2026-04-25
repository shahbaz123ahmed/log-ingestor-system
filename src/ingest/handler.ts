// POST /ingest endpoint
import { Request, Response } from 'express';
import { BatchProcessor } from './batch-processor';
import { Pool } from 'pg';
import { QueryFilters } from '../types/log';

// Add this helper function BEFORE the buildSearchQuery function
function buildSearchQuery(filters: QueryFilters) {
    let paramIndex = 1;
    const conditions: string[] = [];
    const values: any[] = [];
    
    // Exact matches
    if (filters.level) {
        conditions.push(`level = $${paramIndex++}`);
        values.push(filters.level);
    }
    if (filters.resourceId) {
        conditions.push(`resource_id = $${paramIndex++}`);
        values.push(filters.resourceId);
    }
    if (filters.traceId) {
        conditions.push(`trace_id = $${paramIndex++}`);
        values.push(filters.traceId);
    }
    if (filters.spanId) {
        conditions.push(`span_id = $${paramIndex++}`);
        values.push(filters.spanId);
    }
    if (filters.commit) {
        conditions.push(`commit_hash = $${paramIndex++}`);
        values.push(filters.commit);
    }
    
    // Full-text search
    if (filters.searchText) {
        conditions.push(`search_vector @@ to_tsquery('english', $${paramIndex++})`);
        values.push(filters.searchText.split(' ').join(' & '));
    }
    
    // Message substring
    if (filters.message) {
        conditions.push(`message ILIKE $${paramIndex++}`);
        values.push(`%${filters.message}%`);
    }
    
    // Regex search
    if (filters.regex) {
        conditions.push(`message ~ $${paramIndex++}`);
        values.push(filters.regex);
    }
    
    // Metadata field
    if (filters.parentResourceId) {
        conditions.push(`metadata->>'parentResourceId' = $${paramIndex++}`);
        values.push(filters.parentResourceId);
    }
    
    // Time range
    if (filters.startTime) {
        conditions.push(`timestamp >= $${paramIndex++}`);
        values.push(filters.startTime);
    }
    if (filters.endTime) {
        conditions.push(`timestamp <= $${paramIndex++}`);
        values.push(filters.endTime);
    }
    
    const whereClause = conditions.length > 0 
        ? `WHERE ${conditions.join(' AND ')}` 
        : '';
    
    const query = `
        SELECT * FROM logs
        ${whereClause}
        ORDER BY timestamp DESC
        LIMIT $${paramIndex++} OFFSET $${paramIndex++}
    `;
    
    values.push(filters.limit || 100, filters.offset || 0);
    
    return { query, values: values };
}

export function createQueryHandler(dbPool: Pool) {
    return async (req: Request, res: Response) => {
        try {
            const filters: QueryFilters = {
                level: req.query.level as string,
                message: req.query.message as string,
                resourceId: req.query.resourceId as string,
                traceId: req.query.traceId as string,
                spanId: req.query.spanId as string,
                commit: req.query.commit as string,
                parentResourceId: req.query.parentResourceId as string,
                startTime: req.query.startTime as string,
                endTime: req.query.endTime as string,
                searchText: req.query.search as string,
                regex: req.query.regex as string,
                limit: req.query.limit ? parseInt(req.query.limit as string) : 100,
                offset: req.query.offset ? parseInt(req.query.offset as string) : 0
            };
            
            const { query, values } = buildSearchQuery(filters);
            const result = await dbPool.query(query, values);
            
            res.json({
                total: result.rowCount,
                logs: result.rows,
                page: Math.floor((filters.offset || 0) / (filters.limit || 100)) + 1
            });
        } catch (err) {
            console.error('Query error:', err);
            res.status(500).json({ error: 'Query failed' });
        }
    };
}

export function createIngestHandler(batchProcessor: BatchProcessor) {
    return async (req: Request, res: Response) => {
        try {
            const log = req.body;
            
            // Validate required fields
            if (!log.level || !log.message || !log.resourceId || !log.timestamp) {
                return res.status(400).json({ error: 'Missing required fields' });
            }
            
            // Add to batch processor (non-blocking)
            await batchProcessor.add(log);
            
            res.status(202).json({ status: 'accepted' });
        } catch (err) {
            console.error('Ingest error:', err);
            res.status(500).json({ error: 'Internal server error' });
        }
    };
}