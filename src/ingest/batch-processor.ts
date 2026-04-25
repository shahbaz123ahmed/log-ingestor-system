import { Pool } from 'pg';
import { LogEntry } from '../types/log';

export class BatchProcessor {
    private buffer: LogEntry[] = [];
    private flushInterval: NodeJS.Timeout;
    private batchSize = 500;      // Flush every 500 logs
    private flushMs = 2000;       // Or every 2 seconds

    constructor(private dbPool: Pool) {
        this.flushInterval = setInterval(() => this.flush(), this.flushMs);
    }

    async add(log: LogEntry): Promise<void> {
        this.buffer.push(log);
        if (this.buffer.length >= this.batchSize) {
            await this.flush();
        }
    }

    private async flush(): Promise<void> {
        if (this.buffer.length === 0) return;

        const logsToInsert = [...this.buffer];
        this.buffer = [];

        const client = await this.dbPool.connect();
        try {
            await client.query('BEGIN');
            
            for (const log of logsToInsert) {
                await client.query(
                    `INSERT INTO logs 
                     (level, message, resource_id, timestamp, trace_id, span_id, commit_hash, metadata)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                    [
                        log.level,
                        log.message,
                        log.resourceId,
                        log.timestamp,
                        log.traceId,
                        log.spanId,
                        log.commit,
                        JSON.stringify(log.metadata)
                    ]
                );
            }
            
            await client.query('COMMIT');
            console.log(`✅ Flushed ${logsToInsert.length} logs to database`);
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Batch insert failed:', err);
            // Optional: Re-add failed logs to buffer or dead-letter queue
            // this.buffer.unshift(...logsToInsert); // Uncomment to retry
        } finally {
            client.release();
        }
    }

    async shutdown(): Promise<void> {
        console.log('Shutting down batch processor...');
        clearInterval(this.flushInterval);
        await this.flush();
    }
}