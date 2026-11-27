DROP POLICY IF EXISTS "Anyone can read farmers" ON public.farmers;
CREATE POLICY "Public can read active storefronts" ON public.farmers FOR SELECT
USING (coalesce(is_blocked,false) = false OR auth.uid() = user_id);

DROP POLICY IF EXISTS "Anyone can read reviews" ON public.reviews;
CREATE POLICY "Public can read reviews of visible products" ON public.reviews FOR SELECT
USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.products p WHERE p.id = reviews.product_id AND p.is_deleted = false));

DROP POLICY IF EXISTS "Anyone can read review_images" ON public.review_images;
CREATE POLICY "Public can read images of visible reviews" ON public.review_images FOR SELECT
USING (EXISTS (SELECT 1 FROM public.reviews r WHERE r.id = review_images.review_id));