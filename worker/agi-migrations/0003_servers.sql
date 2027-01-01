-- Which hosting company a visit came from, by its network (worker/network-index.js), or NULL.
ALTER TABLE visits ADD COLUMN host TEXT;
-- How many of a place's visits did: most likely bots and scanners, not people.
ALTER TABLE places ADD COLUMN servers INTEGER NOT NULL DEFAULT 0;
