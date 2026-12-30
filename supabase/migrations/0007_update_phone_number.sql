-- Update Two Pencils Design Studio phone and WhatsApp number to +91 94864 65877
update public.organisations
set phone = '+91 94864 65877',
    whatsapp = '+91 94864 65877'
where id = '00000000-0000-0000-0000-000000000001';

update public.integrations
set config = jsonb_set(coalesce(config, '{}'::jsonb), '{number}', '"919486465877"'::jsonb)
where provider = 'whatsapp_business';

update public.email_templates
set body = replace(body, '919962276768', '919486465877')
where body like '%919962276768%';
