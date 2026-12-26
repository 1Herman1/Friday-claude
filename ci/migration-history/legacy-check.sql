-- Synthetic upgrade-only rows, no provider or business-case replay.
DO $$ BEGIN
 IF (SELECT count(*) FROM users WHERE id='legacy-guest' AND email IS NULL AND phone IS NULL) <> 1
 OR (SELECT count(*) FROM orders WHERE id IN ('legacy-pending','legacy-paid') AND "paymentId" IS NULL AND "bonusAccruedAt" IS NULL) <> 2
 OR (SELECT count(*) FROM bonus_accounts WHERE id='legacy-orphan' AND "userId" IS NULL) <> 1
 OR (SELECT count(*) FROM payment_attempts) <> 0
 OR (SELECT count(*) FROM payment_checkout_contexts) <> 0
 THEN RAISE EXCEPTION 'synthetic legacy preservation failed'; END IF;
END $$;
