-- Which VPN a visit came through, by its network (worker/network-index.js), or NULL.
ALTER TABLE visits ADD COLUMN vpn TEXT;
-- How many of a place's visits did. The public map gets this count, not the VPN's name.
ALTER TABLE places ADD COLUMN vpn INTEGER NOT NULL DEFAULT 0;
