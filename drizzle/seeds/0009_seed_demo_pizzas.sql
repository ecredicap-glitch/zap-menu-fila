INSERT INTO public.menu_items (id, establishment_id, category_id, name, description, price_cents, image_url, preparation_minutes, is_featured, sort_order) VALUES
('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Margherita da casa', 'Molho de tomate italiano, mussarela de búfala, manjericão fresco e azeite extravirgem.', 4490, '/__l5e/assets-v1/2e5535d2-eeb6-4604-92da-b2a432c9f497/pizza-hero.png', 22, true, 0),
('30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Portuguesa do forno', 'Presunto, mussarela, cebola, azeitonas pretas e orégano sobre molho caseiro.', 4990, '/__l5e/assets-v1/08f7f493-ff11-4490-b31b-d2199fa9aa47/pizza-portuguesa.png', 25, true, 1),
('30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Calabresa artesanal', 'Calabresa fatiada, mussarela, cebola roxa levemente tostada e orégano.', 4590, NULL, 23, false, 2),
('30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Quatro queijos', 'Mussarela, gorgonzola, parmesão e catupiry com toque de mel.', 5290, NULL, 25, false, 3);

INSERT INTO public.item_options (id, establishment_id, menu_item_id, name, price_cents) VALUES
('40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'Borda de catupiry', 900),
('40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', 'Mussarela extra', 700);
