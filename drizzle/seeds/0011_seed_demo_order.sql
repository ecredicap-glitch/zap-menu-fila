INSERT INTO public.customers (id, establishment_id, name, phone) VALUES
('50000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Cliente demonstração', '5511999990001');

INSERT INTO public.orders (id, establishment_id, customer_id, code, tracking_token, channel, fulfillment, status, total_cents, preparation_minutes, estimated_wait_min, estimated_wait_max, created_at) VALUES
('60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'DEMO-01', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'digital', 'pickup', 'preparing', 4490, 22, 18, 23, now() - interval '6 minutes');

INSERT INTO public.order_items (establishment_id, order_id, menu_item_id, name_snapshot, unit_price_cents, quantity, options, line_total_cents) VALUES
('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Margherita da casa', 4490, 1, '[]', 4490);

INSERT INTO public.order_status_history (establishment_id, order_id, status, note) VALUES
('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'received', 'Pedido recebido pelo cardápio digital'),
('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'confirmed', 'Pedido confirmado'),
('10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'preparing', 'Pedido na cozinha');
