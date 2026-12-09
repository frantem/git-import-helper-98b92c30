DROP POLICY IF EXISTS "Anyone can read app_settings" ON public.app_settings;
CREATE POLICY "Anyone can read public app_settings" ON public.app_settings FOR SELECT
USING (key <> 'admin_telegram_chat_id' OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_roles.user_id = auth.uid() AND user_roles.role = 'admin'));

DROP POLICY IF EXISTS "Anyone can read products" ON public.products;
CREATE POLICY "Anyone can read available products" ON public.products FOR SELECT
USING (
  is_deleted = false
  OR EXISTS (SELECT 1 FROM public.farmers f WHERE f.id = products.farmer_id AND f.user_id = auth.uid())
  OR EXISTS (SELECT 1 FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id WHERE oi.product_id = products.id AND o.buyer_id = auth.uid())
);