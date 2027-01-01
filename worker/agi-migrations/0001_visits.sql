-- Private: one row per visit, for analysis. Never served. No IP address, full user agent
-- or visitor ID. No index on purpose: an index would double the rows written per visit.
CREATE TABLE visits (
  id INTEGER PRIMARY KEY,
  ts TEXT NOT NULL,          -- ISO-8601, UTC
  precision TEXT NOT NULL,   -- city | region | country | unknown: how well the IP was placed
  continent TEXT, country TEXT, region TEXT, city TEXT,
  lat REAL, lon REAL,        -- rounded to 0.1 degrees
  timezone TEXT,
  asn INTEGER, network TEXT, -- the internet provider
  colo TEXT,                 -- Cloudflare data centre that answered
  device TEXT, browser TEXT, os TEXT,
  language TEXT,
  referrer TEXT,             -- host only
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT
);

-- Public: what /map.json reads. One row per place per day, so it stays small.
CREATE TABLE places (
  day TEXT NOT NULL,         -- YYYY-MM-DD, UTC
  country TEXT NOT NULL, region TEXT NOT NULL, city TEXT NOT NULL, -- '' when unknown
  precision TEXT NOT NULL,
  lat REAL, lon REAL,
  n INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (day, country, region, city)
) WITHOUT ROWID;
