-- Spreads the demo orders made by `npm run seed` over the past three months.
--
-- The seed script works through the API, which stamps every step with the current time, so all of
-- its orders land on the day it ran and the reports chart shows a single bar. This script rewrites
-- the dates of those orders and of everything that records them: status history, payments,
-- waybills, notifications and audit entries. The order page, the bell, the audit log and the
-- reports then tell one consistent story. Only data changes; the schema does not.
--
-- Scope: only orders between two companies that have a user with a `.test` email address, which is
-- what the seed creates. Orders of real companies are never touched.
--
-- Re-runnable: every date is computed from the order's number, its id and the time the newest
-- seeded order was inserted (orders.created_at, which this script leaves alone), never from the
-- current dates. Running it twice gives the same result; after a new seed run the newer orders are
-- spread too.
--
-- Run it after `npm run seed`, against the database the API uses, for example:
--   docker exec -i restock-postgres-1 psql -U postgres -d restock -v ON_ERROR_STOP=1 < scripts/spread-seed-dates.sql

BEGIN;

-- Companies created by the seed.
CREATE TEMP TABLE seed_companies ON COMMIT DROP AS
SELECT DISTINCT u.company_id AS id
FROM users u
WHERE u.email LIKE '%.test' AND u.company_id IS NOT NULL;

-- "Now" for the demo: when the newest seeded order was inserted (orders.created_at, which this script
-- never changes). Measuring against it rather than now() keeps re-runs identical.
CREATE TEMP TABLE demo_now ON COMMIT DROP AS
SELECT coalesce(max(o.created_at), now()) AS at
FROM orders o
WHERE o.retailer_id IN (SELECT id FROM seed_companies)
  AND o.distributor_id IN (SELECT id FROM seed_companies);

-- A stable pseudo-random number in [0, 1) per order and purpose, so re-runs give the same dates.
CREATE FUNCTION pg_temp.jitter(key text) RETURNS double precision
LANGUAGE sql IMMUTABLE AS $$ SELECT ((hashtext(key)::bigint & 2147483647) % 100000) / 100000.0 $$;

-- 1. The new timeline of every seeded order.
--    Its age depends on how far it got: open orders are a few days old, finished ones (delivered,
--    cancelled, rejected) up to three months. Within each group a lower order number is older, so
--    the numbers still run in time order. The working day is 09:00-19:00 Tbilisi time (UTC+4).
CREATE TEMP TABLE plan ON COMMIT DROP AS
WITH seeded AS (
    SELECT o.*
    FROM orders o
    WHERE o.retailer_id IN (SELECT id FROM seed_companies)
      AND o.distributor_id IN (SELECT id FROM seed_companies)
      AND o.placed_at IS NOT NULL
),
anchor AS (
    -- The Tbilisi date of the newest seeded order: "today" for the demo, stable across re-runs.
    SELECT ((max(created_at) AT TIME ZONE 'Asia/Tbilisi')::date) AS day FROM seeded
),
ranked AS (
    SELECT s.*,
           CASE s.status
               WHEN 'placed'    THEN 0  WHEN 'confirmed' THEN 1  WHEN 'preparing' THEN 1
               WHEN 'shipped'   THEN 2  ELSE 5
           END AS min_age,
           CASE s.status
               WHEN 'placed'    THEN 3  WHEN 'confirmed' THEN 5  WHEN 'preparing' THEN 6
               WHEN 'shipped'   THEN 8  ELSE 88
           END AS max_age,
           -- 0 for the newest order of its group, 1 for the oldest.
           percent_rank() OVER (
               PARTITION BY CASE WHEN s.status IN ('delivered', 'cancelled', 'rejected') THEN 'finished' ELSE s.status::text END
               ORDER BY s.order_number DESC) AS age_rank
    FROM seeded s
),
placed AS (
    SELECT r.*,
           -- The day: the rank picks the place in the age range, plus up to two days of noise.
           ((a.day - (r.min_age + round((r.max_age - r.min_age) * r.age_rank
                                         + 2 * pg_temp.jitter(r.id::text || 'day'))::int))
               + time '09:00' + pg_temp.jitter(r.id::text || 'minute') * interval '10 hours')
               AT TIME ZONE 'Asia/Tbilisi' AS new_placed
    FROM ranked r CROSS JOIN anchor a
),
steps AS (
    SELECT p.id, p.order_number, p.payment_term_days, p.requested_delivery_date,
           p.confirmed_at, p.shipped_at, p.delivered_at, p.cancelled_at,
           p.new_placed,
           p.new_placed + interval '1 hour'  + pg_temp.jitter(p.id::text || 'c') * interval '4 hours' AS new_confirmed,
           p.new_placed + interval '6 hours' + pg_temp.jitter(p.id::text || 'p') * interval '6 hours' AS new_preparing,
           p.new_placed + interval '1 day'   + pg_temp.jitter(p.id::text || 's') * interval '6 hours' AS new_shipped,
           p.new_placed + interval '2 days'  + pg_temp.jitter(p.id::text || 'd') * interval '6 hours' AS new_delivered,
           -- Cancelled or rejected: after any confirmation or preparation, before it would have shipped.
           p.new_placed + interval '13 hours' + pg_temp.jitter(p.id::text || 'x') * interval '6 hours' AS new_ended
    FROM placed p
)
-- Nothing may lie after the demo's "now": an order whose last step would, moves back as a whole.
SELECT s.id, s.order_number, s.payment_term_days, s.requested_delivery_date,
       s.confirmed_at IS NOT NULL AS was_confirmed,
       s.shipped_at   IS NOT NULL AS was_shipped,
       s.delivered_at IS NOT NULL AS was_delivered,
       s.cancelled_at IS NOT NULL AS was_ended,
       s.new_placed    - g.back AS placed_at,
       s.new_confirmed - g.back AS confirmed_at,
       s.new_preparing - g.back AS preparing_at,
       s.new_shipped   - g.back AS shipped_at,
       s.new_delivered - g.back AS delivered_at,
       s.new_ended     - g.back AS ended_at
FROM steps s
CROSS JOIN LATERAL (
    SELECT greatest(interval '0',
                    greatest(s.new_placed,
                             CASE WHEN s.confirmed_at IS NOT NULL THEN s.new_confirmed END,
                             CASE WHEN s.shipped_at   IS NOT NULL THEN s.new_shipped END,
                             CASE WHEN s.delivered_at IS NOT NULL THEN s.new_delivered END,
                             CASE WHEN s.cancelled_at IS NOT NULL THEN s.new_ended END)
                    - ((SELECT at FROM demo_now) - interval '30 minutes')) AS back
) g;

-- 2. Payments: the first a couple of days after delivery (or after the last step reached), each
--    later one four days on, never in the future.
CREATE TEMP TABLE payment_plan ON COMMIT DROP AS
SELECT pay.id, pay.order_id,
       row_number() OVER (PARTITION BY pay.order_id ORDER BY pay.paid_at, pay.id) AS nth,
       least(coalesce(CASE WHEN p.was_delivered THEN p.delivered_at END,
                      CASE WHEN p.was_shipped THEN p.shipped_at END,
                      p.confirmed_at)
                 + interval '1 day'
                 + (row_number() OVER (PARTITION BY pay.order_id ORDER BY pay.paid_at, pay.id) - 1) * interval '4 days'
                 + pg_temp.jitter(pay.id::text) * interval '8 hours',
             (SELECT at FROM demo_now) - interval '10 minutes') AS paid_at
FROM payments pay
JOIN plan p ON p.id = pay.order_id;

-- 3. Waybills: issued shortly before the goods leave, closed on delivery.
CREATE TEMP TABLE waybill_plan ON COMMIT DROP AS
SELECT w.id, w.order_id,
       CASE WHEN p.was_shipped THEN p.shipped_at - interval '40 minutes' ELSE p.preparing_at + interval '1 hour' END AS created_at,
       CASE WHEN p.was_shipped THEN p.shipped_at - interval '10 minutes' ELSE p.preparing_at + interval '90 minutes' END AS activated_at,
       CASE WHEN p.was_delivered THEN p.delivered_at END AS closed_at
FROM waybills w
JOIN plan p ON p.id = w.order_id;

-- ---------------------------------------------------------------- apply

UPDATE orders o SET
    placed_at    = p.placed_at,
    confirmed_at = CASE WHEN p.was_confirmed THEN p.confirmed_at END,
    shipped_at   = CASE WHEN p.was_shipped   THEN p.shipped_at END,
    delivered_at = CASE WHEN p.was_delivered THEN p.delivered_at END,
    cancelled_at = CASE WHEN p.was_ended     THEN p.ended_at END,
    -- As the API computes it: the payment term starts on the (UTC) day of delivery.
    due_date     = CASE WHEN p.was_delivered THEN (p.delivered_at AT TIME ZONE 'UTC')::date + p.payment_term_days END,
    requested_delivery_date = CASE WHEN p.requested_delivery_date IS NOT NULL
                                   THEN ((p.placed_at AT TIME ZONE 'Asia/Tbilisi')::date + 3) END
FROM plan p
WHERE o.id = p.id;

UPDATE order_status_history h SET created_at = CASE h.to_status
        WHEN 'placed'    THEN p.placed_at
        WHEN 'confirmed' THEN p.confirmed_at
        WHEN 'preparing' THEN p.preparing_at
        WHEN 'shipped'   THEN p.shipped_at
        WHEN 'delivered' THEN p.delivered_at
        ELSE p.ended_at                                  -- cancelled, rejected
    END
FROM plan p
WHERE h.order_id = p.id;

UPDATE payments pay SET paid_at = pp.paid_at
FROM payment_plan pp
WHERE pay.id = pp.id;

UPDATE waybills w SET
    created_at   = wp.created_at,
    activated_at = CASE WHEN w.activated_at IS NOT NULL THEN wp.activated_at END,
    closed_at    = CASE WHEN w.closed_at    IS NOT NULL THEN coalesce(wp.closed_at, w.closed_at) END
FROM waybill_plan wp
WHERE w.id = wp.id;

-- Notifications, a few seconds after the step they announce. The nth "payment recorded" of an
-- order (per recipient) belongs to its nth payment.
WITH targets AS (
    SELECT n.id,
           CASE n.type
               WHEN 'order.placed' THEN p.placed_at
               WHEN 'order.status_changed' THEN CASE n.payload ->> 'status'
                   WHEN 'confirmed' THEN p.confirmed_at
                   WHEN 'preparing' THEN p.preparing_at
                   WHEN 'shipped'   THEN p.shipped_at
                   WHEN 'delivered' THEN p.delivered_at
                   ELSE p.ended_at
               END
               WHEN 'waybill.activated' THEN (SELECT min(wp.activated_at) FROM waybill_plan wp WHERE wp.order_id = p.id)
               WHEN 'payment.recorded' THEN (
                   SELECT pp.paid_at FROM payment_plan pp
                   WHERE pp.order_id = p.id
                     AND pp.nth = (SELECT count(*) FROM notifications n2
                                   WHERE n2.user_id = n.user_id AND n2.type = 'payment.recorded'
                                     AND n2.payload ->> 'orderId' = n.payload ->> 'orderId'
                                     AND (n2.id <= n.id)))
           END + interval '5 seconds' AS at
    FROM notifications n
    JOIN plan p ON p.id::text = n.payload ->> 'orderId'
)
UPDATE notifications n SET
    created_at = t.at,
    read_at    = CASE WHEN n.read_at IS NOT NULL
                      THEN least(t.at + interval '1 hour' + pg_temp.jitter(n.id::text) * interval '20 hours', (SELECT at FROM demo_now)) END
FROM targets t
WHERE n.id = t.id AND t.at IS NOT NULL;

-- Audit entries about the orders and their waybills, at the moment of the step they record.
WITH targets AS (
    SELECT a.id,
           CASE a.action
               WHEN 'place'     THEN p.placed_at
               WHEN 'confirmed' THEN p.confirmed_at
               WHEN 'preparing' THEN p.preparing_at
               WHEN 'shipped'   THEN p.shipped_at
               WHEN 'delivered' THEN p.delivered_at
               WHEN 'cancelled' THEN p.ended_at
               WHEN 'rejected'  THEN p.ended_at
               WHEN 'record_payment' THEN (
                   SELECT pp.paid_at FROM payment_plan pp
                   WHERE pp.order_id = p.id
                     AND pp.nth = (SELECT count(*) FROM audit_logs a2
                                   WHERE a2.entity_type = 'order' AND a2.entity_id = a.entity_id
                                     AND a2.action = 'record_payment' AND a2.id <= a.id))
           END AS at
    FROM audit_logs a
    JOIN plan p ON a.entity_type = 'order' AND a.entity_id = p.id
    UNION ALL
    SELECT a.id,
           CASE a.action
               WHEN 'create'    THEN wp.created_at
               WHEN 'activated' THEN wp.activated_at
               WHEN 'closed'    THEN wp.closed_at
           END
    FROM audit_logs a
    JOIN waybill_plan wp ON a.entity_type = 'waybill' AND a.entity_id = wp.id
)
UPDATE audit_logs a SET created_at = t.at
FROM targets t
WHERE a.id = t.id AND t.at IS NOT NULL;

-- A summary, so whoever runs it can see what happened.
SELECT count(*)                                         AS orders_spread,
       to_char(min(placed_at) AT TIME ZONE 'Asia/Tbilisi', 'DD.MM.YYYY') AS earliest,
       to_char(max(placed_at) AT TIME ZONE 'Asia/Tbilisi', 'DD.MM.YYYY') AS latest,
       count(DISTINCT (placed_at AT TIME ZONE 'Asia/Tbilisi')::date) AS distinct_days
FROM plan;

COMMIT;
