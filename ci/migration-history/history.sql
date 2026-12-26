SELECT COALESCE(json_agg(h ORDER BY migration_name), '[]'::json)
FROM (SELECT * FROM public._prisma_migrations) h;
