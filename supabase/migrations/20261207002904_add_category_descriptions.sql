-- Category purpose is private user-authored text; existing rows stay unchanged.
alter table public.categories
  add column description text;

alter table public.categories
  add constraint categories_description_length
  check (description is null or (btrim(description) <> '' and char_length(description) <= 300));

comment on column public.categories.description is
  'Optional user-authored category purpose, protected by the existing owner RLS policy.';
