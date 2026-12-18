CREATE TABLE IF NOT EXISTS tsun_hub.ig_requests(
 id text PRIMARY KEY, scope text NOT NULL, status text NOT NULL CHECK(status in ('pending','approved','declined','posted','withdrawn')),
 revision text NOT NULL, payload jsonb NOT NULL, removal boolean NOT NULL DEFAULT false,
 updated timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON tsun_hub.ig_requests FROM PUBLIC;
ALTER TABLE tsun_hub.ig_requests ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON tsun_hub.ig_requests TO merchant_order_store;
CREATE POLICY ig_request_service ON tsun_hub.ig_requests FOR ALL TO merchant_order_store USING (true) WITH CHECK (true);
-- Install as the same application role that manages tsun_hub.missing_pet, or grant the service role explicit access.
