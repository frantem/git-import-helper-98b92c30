-- Run through the SQL data tool. All fixtures and orders roll back on success.
DO $$
DECLARE
  farmer uuid := gen_random_uuid();
  product uuid := gen_random_uuid();
  other_product uuid := gen_random_uuid();
  box uuid := gen_random_uuid();
  ribbon uuid := gen_random_uuid();
  radio_one uuid := gen_random_uuid();
  radio_two uuid := gen_random_uuid();
  foreign_addon uuid := gen_random_uuid();
  variant uuid := gen_random_uuid();
  result jsonb;
  saved record;
  base_item jsonb;
  invalid_ids jsonb;
BEGIN
  BEGIN
    INSERT INTO public.farmers (id, name, slug, pickup_enabled)
      VALUES (farmer, 'Проверка дополнений', 'addon-test-' || farmer, true);
    INSERT INTO public.products (id, farmer_id, title, price, unit)
      VALUES (product, farmer, 'Тестовый товар', 1000, 'шт'),
             (other_product, farmer, 'Другой товар', 2000, 'шт');
    INSERT INTO public.product_variants (id, product_id, label, price, unit)
      VALUES (variant, product, 'Большой', 1500, 'шт');
    INSERT INTO public.product_addons (id, product_id, name, price, selection_type)
      VALUES (box, product, 'Коробка', 250, 'checkbox'),
             (ribbon, product, 'Лента', 50, 'checkbox'),
             (radio_one, product, 'Упаковка 1', 500, 'radio'),
             (radio_two, product, 'Упаковка 2', 900, 'radio'),
             (foreign_addon, other_product, 'Чужое дополнение', 100, 'checkbox');
    base_item := jsonb_build_object('product_id', product, 'quantity', 2,
      'addon_ids', jsonb_build_array(box, ribbon),
      'addons', jsonb_build_array(jsonb_build_object('price', 0, 'name', 'Подмена')),
      'fields', jsonb_build_array(jsonb_build_object('label', 'Размер', 'value', 'M')));

    result := public.create_guest_order(farmer, jsonb_build_array(base_item), 'Проверка заказа', '+375290000001', 'self');
    SELECT oi.unit_price, oi.quantity, oi.custom_fields, o.total_amount INTO saved
      FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id
      WHERE o.id = (result ->> 'order_id')::uuid;
    IF (result ->> 'total')::int <> 2600 OR saved.total_amount <> 2600 OR saved.unit_price <> 1300 OR saved.quantity <> 2 THEN
      RAISE EXCEPTION 'Addons must be charged for each unit';
    END IF;
    IF saved.custom_fields -> 'addons' <> jsonb_build_array(
        jsonb_build_object('addonId', box, 'name', 'Коробка', 'price', 250),
        jsonb_build_object('addonId', ribbon, 'name', 'Лента', 'price', 50))
        OR saved.custom_fields #>> '{fields,0,value}' <> 'M' THEN
      RAISE EXCEPTION 'Order must preserve real addon names/prices and fields';
    END IF;

    result := public.create_guest_order(farmer, jsonb_build_array(base_item || jsonb_build_object('variant_id', variant)), 'Проверка заказа', '+375330000002', 'self');
    SELECT unit_price, variant_label INTO saved FROM public.order_items WHERE order_id = (result ->> 'order_id')::uuid;
    IF (result ->> 'total')::int <> 3600 OR saved.unit_price <> 1800 OR saved.variant_label <> 'Большой' THEN
      RAISE EXCEPTION 'Variant and addon prices must be combined';
    END IF;

    result := public.create_guest_order(farmer, jsonb_build_array(base_item - 'addon_ids' - 'addons'), 'Проверка заказа', '+375440000003', 'self');
    IF (result ->> 'total')::int <> 2000 THEN RAISE EXCEPTION 'Unselected addons must not be charged'; END IF;

    FOREACH invalid_ids IN ARRAY ARRAY[
      jsonb_build_array(foreign_addon), jsonb_build_array(box, box),
      jsonb_build_array(radio_one, radio_two), jsonb_build_array(gen_random_uuid()),
      jsonb_build_array('invalid-id'), 'null'::jsonb
    ] LOOP
      BEGIN
        PERFORM public.create_guest_order(farmer, jsonb_build_array(base_item || jsonb_build_object('addon_ids', invalid_ids)), 'Проверка заказа', '+375250000004', 'self');
        RAISE EXCEPTION 'Invalid addon selection was accepted: %', invalid_ids;
      EXCEPTION WHEN raise_exception THEN
        IF SQLERRM <> 'ADDON_INVALID' THEN RAISE; END IF;
      END;
    END LOOP;

    RAISE EXCEPTION USING ERRCODE = 'P9999', MESSAGE = 'Rollback successful test fixtures';
  EXCEPTION WHEN SQLSTATE 'P9999' THEN
    RAISE NOTICE 'PASS: per-unit prices, snapshots, variants, no addons, foreign/duplicate/radio/deleted/invalid addons';
  END;
END $$;