INSERT INTO public.menu_items (id, establishment_id, category_id, name, description, price_cents, image_url, preparation_minutes, is_featured, sort_order) VALUES
('30000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'Smash da casa', 'Dois discos de carne, cheddar inglês, alface, tomate e molho especial no brioche.', 2890, '/__l5e/assets-v1/7acee8b3-1bd9-4d33-b777-3b7464f46db7/smash-burger.png', 16, true, 0),
('30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000003', 'Frango na chapa', 'Frango grelhado, queijo derretido, alface, tomate e maionese da casa no pão artesanal.', 2590, '/__l5e/assets-v1/14833d46-355b-4816-8b35-120db0fb9ba4/frango-sanduiche.png', 15, true, 1),
('30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004', 'Batata crocante', 'Porção generosa de batatas douradas com páprica e sal de ervas.', 1490, NULL, 10, false, 0),
('30000000-0000-4000-8000-000000000008', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000004', 'Milk-shake de baunilha', 'Milk-shake cremoso de baunilha com calda de caramelo.', 1890, NULL, 6, false, 1);

INSERT INTO public.item_options (id, establishment_id, menu_item_id, name, price_cents) VALUES
('40000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000005', 'Bacon crocante', 600),
('40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000006', 'Queijo extra', 400);
