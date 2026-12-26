SELECT json_build_object(
 'users', (SELECT json_agg(u ORDER BY id) FROM users u WHERE id='legacy-guest'),
 'orders', (SELECT json_agg(o ORDER BY id) FROM orders o WHERE id IN ('legacy-pending','legacy-paid')),
 'bonus_accounts', (SELECT json_agg(b ORDER BY id) FROM bonus_accounts b WHERE id='legacy-orphan')
);
