INSERT INTO public.establishments (id, name, slug, kind, description, phone, address, cover_url, kitchen_capacity, delivery_minutes, preparation_buffer_minutes, opening_hours) VALUES
('10000000-0000-4000-8000-000000000001', 'Forno & Fila', 'forno-e-fila', 'pizzeria', 'Pizzas de fermentação lenta, ingredientes frescos e aquele cheirinho de forno a lenha.', '(11) 4002-1001', 'Rua das Oliveiras, 125 — São Paulo', '/__l5e/assets-v1/2e5535d2-eeb6-4604-92da-b2a432c9f497/pizza-hero.png', 4, 25, 5, '{"seg-sex":"18:00–23:00","sab-dom":"12:00–23:30"}'),
('10000000-0000-4000-8000-000000000002', 'Ponto do Lanche', 'ponto-do-lanche', 'snack_bar', 'Smash burgers, sanduíches na chapa e milk-shakes cremosos, sem demora.', '(11) 4002-1002', 'Avenida Central, 480 — São Paulo', '/__l5e/assets-v1/7acee8b3-1bd9-4d33-b777-3b7464f46db7/smash-burger.png', 6, 20, 4, '{"seg-dom":"11:00–23:00"}');

INSERT INTO public.categories (id, establishment_id, name, sort_order) VALUES
('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Pizzas artesanais', 0),
('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Bebidas', 1),
('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Sanduíches', 0),
('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'Para acompanhar', 1);
