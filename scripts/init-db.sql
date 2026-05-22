-- Create databases for platform services
SELECT 'CREATE DATABASE hive_metastore' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hive_metastore')\gexec
SELECT 'CREATE DATABASE dolphinscheduler' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'dolphinscheduler')\gexec
SELECT 'CREATE DATABASE bigdata_platform' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'bigdata_platform')\gexec

\c hive_metastore
GRANT ALL PRIVILEGES ON SCHEMA public TO bigdata;
\c dolphinscheduler
GRANT ALL PRIVILEGES ON SCHEMA public TO bigdata;
\c bigdata_platform
GRANT ALL PRIVILEGES ON SCHEMA public TO bigdata;

\c bigdata_platform;

-- Platform tables
CREATE TABLE IF NOT EXISTS scripts (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    content TEXT,
    database_name VARCHAR(100),
    folder VARCHAR(255) DEFAULT '/',
    is_favorite BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS query_history (
    id SERIAL PRIMARY KEY,
    script TEXT,
    database_name VARCHAR(100),
    status VARCHAR(50),
    duration_ms INTEGER,
    rows_count INTEGER,
    error_message TEXT,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_settings (
    id SERIAL PRIMARY KEY,
    theme VARCHAR(20) DEFAULT 'light',
    default_database VARCHAR(100) DEFAULT 'default',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS data_sources (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    type VARCHAR(50) NOT NULL,
    description TEXT,
    config JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sync_jobs (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    data_source_id INTEGER REFERENCES data_sources(id),
    source_object VARCHAR(200) NOT NULL,
    target_catalog VARCHAR(100) DEFAULT 'hive',
    target_schema VARCHAR(100) NOT NULL,
    target_table VARCHAR(100) NOT NULL,
    sync_mode VARCHAR(20) NOT NULL DEFAULT 'full',
    incremental_column VARCHAR(100),
    incremental_init_value VARCHAR(255),
    cron_expression VARCHAR(100),
    is_enabled BOOLEAN DEFAULT FALSE,
    ds_process_code BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sync_job_mappings (
    id SERIAL PRIMARY KEY,
    sync_job_id INTEGER REFERENCES sync_jobs(id) ON DELETE CASCADE,
    source_column VARCHAR(100) NOT NULL,
    target_column VARCHAR(100) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    is_key BOOLEAN DEFAULT FALSE,
    transform_expr TEXT,
    sort_order INTEGER DEFAULT 0
);

-- Insert default settings
INSERT INTO user_settings (theme, default_database)
VALUES ('light', 'default')
ON CONFLICT DO NOTHING;

-- Insert sample scripts
INSERT INTO scripts (name, content, database_name, folder)
VALUES
('示例-创建ODS表', $$CREATE SCHEMA IF NOT EXISTS ods;

CREATE TABLE IF NOT EXISTS ods.user_log (
    user_id VARCHAR,
    event_type VARCHAR,
    event_time TIMESTAMP,
    page_url VARCHAR,
    dt VARCHAR
)
WITH (
    partitioned_by = ARRAY['dt'],
    format = 'PARQUET'
);$$, 'hive', '/示例'),

('示例-查询DWS汇总', $$SELECT
    dt,
    event_type,
    COUNT(*) AS event_count,
    COUNT(DISTINCT user_id) AS uv
FROM dws.event_summary
WHERE dt = '2024-01-01'
GROUP BY dt, event_type
ORDER BY event_count DESC;$$, 'hive', '/示例'),

('示例-HDFS路径查询', $$SELECT * FROM hive.default.sample_table LIMIT 100;$$, 'hive', '/示例');
