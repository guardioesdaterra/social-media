-- READ-ONLY row counts (no writes). Run via the manual DB workflow.
select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text as row_count
from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by 1;
select name, updated_at, jsonb_typeof(data) as data_type, length(data::text) as data_len from public.eg_notes order by updated_at desc limit 20;
