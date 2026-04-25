-- Table and indexes schema
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE logs (
    id BIGSERIAL PRIMARY KEY,
    level VARCHAR(20),
    message TEXT,
    resource_id VARCHAR(100),
    timestamp TIMESTAMPTZ NOT NULL,
    trace_id VARCHAR(100),
    span_id VARCHAR(100),
    commit_hash VARCHAR(40),
    metadata JSONB,
    -- For full-text search
    search_vector TSVECTOR GENERATED ALWAYS AS (
        setweight(to_tsvector('english', coalesce(message, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(level, '')), 'B') ||
        setweight(to_tsvector('english', coalesce(trace_id, '')), 'C')
    ) STORED
);

-- Indexes for performance
CREATE INDEX idx_logs_timestamp ON logs(timestamp DESC);
CREATE INDEX idx_logs_level ON logs(level);
CREATE INDEX idx_logs_resource_id ON logs(resource_id);
CREATE INDEX idx_logs_trace_id ON logs(trace_id);
CREATE INDEX idx_gin_search_vector ON logs USING GIN(search_vector);
CREATE INDEX idx_gin_metadata ON logs USING GIN(metadata);

-- Partition by month for time-range queries (bonus)
-- (Implement after basic version if time permits)