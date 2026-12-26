SET search_path TO public;
INSERT INTO users (id,name,"updatedAt") VALUES ('legacy-guest','Synthetic guest',CURRENT_TIMESTAMP);
INSERT INTO orders (id,number,"userId","deliveryMethod","recipientName","recipientPhone",subtotal,total,"updatedAt")
VALUES ('legacy-pending','PS-PROOF-LEGACY-PENDING','legacy-guest','pickup','Synthetic','0000000000',10000,10000,CURRENT_TIMESTAMP),
       ('legacy-paid','PS-PROOF-LEGACY-PAID','legacy-guest','pickup','Synthetic','0000000000',10000,10000,CURRENT_TIMESTAMP);
UPDATE orders SET "paymentStatus"='paid',"paidAt"=TIMESTAMP '2026-01-01' WHERE id='legacy-paid';
INSERT INTO bonus_accounts (id,"userId","updatedAt") VALUES ('legacy-orphan',NULL,CURRENT_TIMESTAMP);
