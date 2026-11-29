-- The color scales chosen per theme in admin › "חבילות ותוכן" must be readable by
-- every visitor (the questionnaire shows them). The bookmark mapping stays admin-only.
drop policy if exists "app_settings_read" on public.app_settings;
create policy "app_settings_read" on public.app_settings
  for select to anon, authenticated
  using (key in ('gift_voucher_prices', 'guide_videos', 'application_guides', 'theme_color_scales'));
