export interface LogEntry {
    level: string;
    message: string;
    resourceId: string;
    timestamp: string;
    traceId: string;
    spanId: string;
    commit: string;
    metadata: {
        parentResourceId: string;
    };
}

export interface QueryFilters {
    level?: string;
    message?: string;
    resourceId?: string;
    traceId?: string;
    spanId?: string;
    commit?: string;
    parentResourceId?: string;
    startTime?: string;
    endTime?: string;
    searchText?: string;
    regex?: string;
    limit?: number;
    offset?: number;
}