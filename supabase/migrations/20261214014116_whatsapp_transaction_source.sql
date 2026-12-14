-- Keep WhatsApp-created expenses distinguishable from manual web entries.
alter type public.transaction_source add value if not exists 'whatsapp';
