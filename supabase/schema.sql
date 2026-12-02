-- =====================================================================
-- Kayan Aiki (portail + Facturo) — schéma Supabase
-- À exécuter une fois dans Supabase → SQL Editor → New query → Run.
-- Le script peut être relancé sans casser l'existant.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- Tables ----------------------------------------------------

-- Administrateurs de la plateforme (vous)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Réglages globaux (une seule ligne)
create table if not exists public.app_settings (
  id int primary key default 1 check (id = 1),
  free_monthly_docs int not null default 10 check (free_monthly_docs >= 0),
  pro_monthly_price int not null default 1000 check (pro_monthly_price >= 0),
  payment_instructions text default 'Paiement en ligne via iMoney, ou paiement direct au +227 99 73 56 15 par Nita, Amana, MyNita, AmanaTa, iMoney Finance ou Airtel Money, puis envoi du reçu sur WhatsApp au même numéro.',
  support_whatsapp text default '22799735615'
);
insert into public.app_settings (id) values (1) on conflict (id) do nothing;
-- Utilisations gratuites par jour et par outil pour un compte connecté (scanner, photo, PDF, vidéo)
alter table public.app_settings add column if not exists free_daily_tool_uses int not null default 3
  check (free_daily_tool_uses >= 0);

-- Abonnement de chaque utilisateur, commun à tous les outils du portail.
-- Seul un administrateur peut le modifier (via admin_set_account).
create table if not exists public.accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  plan text not null default 'gratuit' check (plan in ('gratuit','pro')),
  plan_until date,
  suspended boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Entreprise de chaque utilisateur (1 par compte)
create table if not exists public.companies (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  name text not null default '',
  address text, phone text, email text, nif text, rccm text,
  default_tax_rate numeric(5,2) not null default 0 check (default_tax_rate between 0 and 100),
  default_due_days int not null default 30 check (default_due_days >= 0),
  invoice_prefix text not null default 'FAC',
  quote_prefix text not null default 'DEV',
  payment_terms text,
  footer_note text,
  created_at timestamptz not null default now()
);
-- Migration depuis la première version de Facturo (plan stocké dans companies)
drop trigger if exists companies_protect_plan on public.companies;
drop function if exists public.protect_company_plan();
alter table public.companies drop column if exists plan;
alter table public.companies drop column if exists plan_until;
alter table public.companies drop column if exists suspended;

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  phone text, email text, address text, nif text,
  created_at timestamptz not null default now()
);
create index if not exists clients_user_idx on public.clients(user_id);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('devis','facture')),
  number text not null,
  client_id uuid references public.clients(id) on delete restrict,
  issue_date date not null default current_date,
  due_date date,
  status text not null default 'brouillon' check (status in ('brouillon','envoye','accepte','refuse','annule')),
  tax_rate numeric(5,2) not null default 0 check (tax_rate between 0 and 100),
  discount numeric(14,0) not null default 0 check (discount >= 0),
  subtotal numeric(14,0) not null default 0,
  total numeric(14,0) not null default 0,
  notes text,
  source_id uuid references public.documents(id) on delete set null,
  share_token uuid not null unique default gen_random_uuid(),
  last_reminder_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, kind, number)
);
create index if not exists documents_user_idx on public.documents(user_id, created_at);
create index if not exists documents_source_idx on public.documents(source_id);

create table if not exists public.document_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  position int not null default 0,
  description text not null,
  quantity numeric(12,3) not null default 1 check (quantity >= 0),
  unit_price numeric(14,0) not null default 0 check (unit_price >= 0)
);
create index if not exists lines_doc_idx on public.document_lines(document_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  amount numeric(14,0) not null check (amount > 0),
  paid_on date not null default current_date,
  method text,
  reference text,
  created_at timestamptz not null default now()
);
create index if not exists payments_doc_idx on public.payments(document_id);

-- ---------- Fonctions utilitaires --------------------------------------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- Abonnement de l'utilisateur connecté (valeurs par défaut s'il n'a pas de ligne)
create or replace function public.my_account()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'plan',       coalesce(a.plan, 'gratuit'),
    'plan_until', a.plan_until,
    'suspended',  coalesce(a.suspended, false),
    'is_pro',     coalesce(a.plan = 'pro' and (a.plan_until is null or a.plan_until >= current_date), false),
    'is_admin',   exists (select 1 from admins where user_id = auth.uid())
  )
  from (select 1) x
  left join accounts a on a.user_id = auth.uid();
$$;

-- Quota du plan gratuit + comptes suspendus (vérifié côté serveur)
create or replace function public.enforce_doc_quota()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  c accounts;
  lim int;
  n int;
  v_block text;
begin
  v_block := service_blocked('facturo');
  if v_block is not null and not is_admin() then
    raise exception 'Ce service est momentanément indisponible.';
  end if;
  select * into c from accounts where user_id = new.user_id;
  if coalesce(c.suspended, false) then
    raise exception 'Compte suspendu. Contactez le support.';
  end if;
  if c.plan = 'pro' and (c.plan_until is null or c.plan_until >= current_date) then
    return new;
  end if;
  select free_monthly_docs into lim from app_settings where id = 1;
  lim := coalesce(lim, 10);
  select count(*) into n from documents
    where user_id = new.user_id and created_at >= date_trunc('month', now());
  if n >= lim then
    raise exception 'Limite du plan gratuit atteinte (% documents ce mois-ci). Passez en Pro pour continuer.', lim;
  end if;
  return new;
end $$;
drop trigger if exists documents_quota on public.documents;
create trigger documents_quota before insert on public.documents
  for each row execute function public.enforce_doc_quota();

-- Numérotation automatique : FAC-2026-0001, DEV-2026-0001…
create or replace function public.next_doc_number(p_kind text)
returns text language plpgsql stable security invoker set search_path = public as $$
declare
  v_prefix text;
  v_year text := to_char(current_date, 'YYYY');
  v_n int;
begin
  if p_kind not in ('devis','facture') then raise exception 'Type de document invalide'; end if;
  select case when p_kind = 'facture' then invoice_prefix else quote_prefix end
    into v_prefix from companies where user_id = auth.uid();
  v_prefix := coalesce(nullif(trim(v_prefix), ''), case when p_kind = 'facture' then 'FAC' else 'DEV' end);
  select coalesce(max(substring(number from '(\d+)$')::int), 0) + 1 into v_n
    from documents
    where user_id = auth.uid() and kind = p_kind and number like v_prefix || '-' || v_year || '-%';
  return v_prefix || '-' || v_year || '-' || lpad(v_n::text, 4, '0');
end $$;

-- Lien public de consultation (envoyé au client par WhatsApp)
create or replace function public.get_shared_document(p_token uuid)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'document', to_jsonb(d) - 'user_id' - 'share_token' - 'source_id' - 'last_reminder_at',
    'lines', coalesce((
        select json_agg(json_build_object('description', l.description, 'quantity', l.quantity, 'unit_price', l.unit_price) order by l.position)
        from document_lines l where l.document_id = d.id), '[]'::json),
    'client', (select json_build_object('name', c.name, 'address', c.address, 'phone', c.phone, 'email', c.email, 'nif', c.nif)
               from clients c where c.id = d.client_id),
    'company', (select to_jsonb(co) - 'user_id' - 'created_at'
                  - 'default_tax_rate' - 'default_due_days' - 'invoice_prefix' - 'quote_prefix'
                from companies co where co.user_id = d.user_id),
    'paid', coalesce((select sum(p.amount) from payments p where p.document_id = d.id), 0)
  )
  from documents d where d.share_token = p_token;
$$;

-- ---------- Fonctions d'administration ---------------------------------

create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return json_build_object(
    'users',         (select count(*) from auth.users),
    'new_users_30d', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
    'active_30d',    (select count(distinct user_id) from documents where created_at >= now() - interval '30 days'),
    'pro',           (select count(*) from accounts where plan = 'pro' and (plan_until is null or plan_until >= current_date)),
    'pro_expiring',  (select count(*) from accounts where plan = 'pro' and plan_until between current_date and current_date + 7),
    'suspended',     (select count(*) from accounts where suspended),
    'docs_month',    (select count(*) from documents where created_at >= date_trunc('month', now())),
    'billed_month',  (select coalesce(sum(total), 0) from documents
                       where kind = 'facture' and status not in ('brouillon','annule')
                         and issue_date >= date_trunc('month', current_date)::date)
  );
end $$;

create or replace function public.admin_users()
returns table (
  user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz,
  company text, phone text, plan text, plan_until date, suspended boolean,
  docs_total bigint, docs_month bigint, billed_total numeric
) language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return query
  select u.id, u.email::text, u.created_at, u.last_sign_in_at,
         coalesce(c.name, u.raw_user_meta_data->>'full_name'), coalesce(c.phone, u.raw_user_meta_data->>'phone'), coalesce(a.plan, 'gratuit'), a.plan_until, coalesce(a.suspended, false),
         (select count(*) from documents d where d.user_id = u.id),
         (select count(*) from documents d where d.user_id = u.id and d.created_at >= date_trunc('month', now())),
         (select coalesce(sum(d.total), 0) from documents d
            where d.user_id = u.id and d.kind = 'facture' and d.status not in ('brouillon','annule'))
  from auth.users u
  left join companies c on c.user_id = u.id
  left join accounts a on a.user_id = u.id
  order by u.created_at desc;
end $$;

create or replace function public.admin_set_account(p_user uuid, p_plan text, p_until date, p_suspended boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  if p_plan not in ('gratuit','pro') then raise exception 'Plan invalide'; end if;
  insert into accounts (user_id, plan, plan_until, suspended, updated_at)
  values (p_user, p_plan, p_until, p_suspended, now())
  on conflict (user_id) do update
    set plan = excluded.plan, plan_until = excluded.plan_until,
        suspended = excluded.suspended, updated_at = now();
  perform admin_log_event('compte', (select email::text from auth.users where id = p_user),
    format('plan=%s, jusqu''au=%s, suspendu=%s', p_plan, coalesce(p_until::text, '-'), p_suspended));
end $$;

-- ---------- Paiements Pro en ligne (iMoney Encaissement) ----------------

create table if not exists public.pro_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reference text not null unique,            -- notre transaction_id, envoyé à iMoney
  months int not null check (months in (1, 3, 6, 12)),
  amount int not null check (amount > 0),     -- montant attendu (FCFA)
  status text not null default 'initiated'
    check (status in ('initiated','pending','succeeded','failed','refunded')),
  paid_amount numeric,
  provider_reference text,
  msisdn text,
  payment_method text,
  applied boolean not null default false,     -- abonnement déjà prolongé ?
  applied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pro_payments_user_idx on public.pro_payments(user_id, created_at desc);

-- Prix : 12 mois = 10 mois payés (2 mois offerts)
create or replace function public.pro_price(p_months int)
returns int language sql stable security definer set search_path = public as $$
  select case when p_months = 12 then pro_monthly_price * 10 else pro_monthly_price * p_months end
  from app_settings where id = 1;
$$;

-- Crée une référence de paiement pour l'utilisateur connecté
create or replace function public.start_pro_payment(p_months int)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_ref text;
  v_amount int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if p_months not in (1, 3, 6, 12) then raise exception 'Durée invalide'; end if;
  v_amount := pro_price(p_months);
  if coalesce(v_amount, 0) <= 0 then raise exception 'Prix non configuré'; end if;
  v_ref := 'KA-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 24));
  insert into pro_payments (user_id, reference, months, amount) values (auth.uid(), v_ref, p_months, v_amount);
  return json_build_object('reference', v_ref, 'amount', v_amount, 'months', p_months);
end $$;

-- Appelée UNIQUEMENT par la fonction serveur (clé service_role) après vérification auprès d'iMoney
create or replace function public.apply_pro_payment(
  p_reference text, p_status text, p_amount numeric,
  p_provider_ref text default null, p_msisdn text default null, p_method text default null
) returns json language plpgsql security definer set search_path = public as $$
declare
  r pro_payments;
  a accounts;
  v_base date;
  v_until date;
begin
  select * into r from pro_payments where reference = p_reference for update;
  if not found then return json_build_object('ok', false, 'error', 'Référence inconnue'); end if;
  if p_status not in ('initiated','pending','succeeded','failed','refunded') then
    return json_build_object('ok', false, 'error', 'Statut invalide');
  end if;

  update pro_payments set
    status = case when r.applied and p_status <> 'refunded' then 'succeeded' else p_status end,
    paid_amount = coalesce(p_amount, paid_amount),
    provider_reference = coalesce(p_provider_ref, provider_reference),
    msisdn = coalesce(p_msisdn, msisdn),
    payment_method = coalesce(p_method, payment_method),
    updated_at = now()
  where id = r.id;

  if p_status = 'succeeded' and not r.applied then
    if coalesce(p_amount, 0) < r.amount then
      return json_build_object('ok', false, 'error', 'Montant payé inférieur au montant attendu');
    end if;
    select * into a from accounts where user_id = r.user_id for update;
    v_base := greatest(current_date, coalesce(case when a.plan = 'pro' then a.plan_until end, current_date));
    v_until := (v_base + make_interval(months => r.months))::date;
    insert into accounts (user_id, plan, plan_until, updated_at)
    values (r.user_id, 'pro', v_until, now())
    on conflict (user_id) do update set
      plan = 'pro',
      plan_until = case when accounts.plan = 'pro' and accounts.plan_until is null then null else excluded.plan_until end,
      updated_at = now();
    update pro_payments set applied = true, applied_at = now() where id = r.id;
    perform grant_referral_reward(r.user_id);
    return json_build_object('ok', true, 'status', 'succeeded', 'applied', true, 'plan_until', v_until);
  end if;

  return json_build_object('ok', true, 'status', p_status, 'applied', r.applied);
end $$;

create or replace function public.admin_pro_payments()
returns table (
  reference text, email text, months int, amount int, paid_amount numeric, status text,
  applied boolean, payment_method text, msisdn text, created_at timestamptz
) language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return query
  select p.reference, u.email::text, p.months, p.amount, p.paid_amount, p.status,
         p.applied, p.payment_method, p.msisdn, p.created_at
  from pro_payments p join auth.users u on u.id = p.user_id
  order by p.created_at desc
  limit 200;
end $$;

-- ---------- Quota des outils (scanner, photo, PDF, vidéo, studio, outils PDF) --------------
-- Compté côté serveur, par compte et par jour (heure du Niger).
-- Aucun accès direct à la table : uniquement via les fonctions ci-dessous.

create table if not exists public.tool_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  tool text not null check (tool in ('scanner','photo','pdf','video','studio','pdftools','documents','portfolio')),
  day date not null,
  count int not null default 0,
  primary key (user_id, tool, day)
);
-- Mise à jour pour une base existante : autorise le nouvel outil « studio »
alter table public.tool_usage drop constraint if exists tool_usage_tool_check;
alter table public.tool_usage add constraint tool_usage_tool_check check (tool in ('scanner','photo','pdf','video','studio','pdftools','documents','portfolio'));
create index if not exists tool_usage_day_idx on public.tool_usage(day, tool);

create or replace function public.local_today()
returns date language sql stable as $$
  select (now() at time zone 'Africa/Niamey')::date;
$$;

-- Consomme une utilisation. Atomique : impossible de dépasser la limite même avec des clics simultanés.
create or replace function public.use_tool(p_tool text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  a accounts;
  v_pro boolean;
  v_limit int;
  v_count int;
  v_block text;
begin
  if v_uid is null then raise exception 'Connexion requise'; end if;
  if p_tool not in ('scanner','photo','pdf','video','studio','pdftools','documents','portfolio') then raise exception 'Outil inconnu'; end if;

  v_block := service_blocked(case p_tool when 'photo' then 'photo-identite' when 'pdf' then 'compresser' when 'video' then 'compresser' when 'pdftools' then 'pdf' else p_tool end);
  if v_block is not null and not is_admin() then
    return json_build_object('ok', false, 'reason', v_block);
  end if;

  select * into a from accounts where user_id = v_uid;
  if coalesce(a.suspended, false) then
    return json_build_object('ok', false, 'reason', 'suspendu');
  end if;
  v_pro := coalesce(a.plan = 'pro' and (a.plan_until is null or a.plan_until >= current_date), false);
  select free_daily_tool_uses into v_limit from app_settings where id = 1;
  v_limit := coalesce(v_limit, 3);

  if v_pro then
    insert into tool_usage (user_id, tool, day, count) values (v_uid, p_tool, local_today(), 1)
    on conflict (user_id, tool, day) do update set count = tool_usage.count + 1;
    return json_build_object('ok', true, 'pro', true);
  end if;

  insert into tool_usage (user_id, tool, day, count) values (v_uid, p_tool, local_today(), 1)
  on conflict (user_id, tool, day) do update set count = tool_usage.count + 1
    where tool_usage.count < v_limit
  returning count into v_count;

  if v_count is null or v_limit = 0 then
    return json_build_object('ok', false, 'reason', 'limite', 'limit', v_limit, 'remaining', 0);
  end if;
  return json_build_object('ok', true, 'pro', false, 'limit', v_limit, 'remaining', greatest(v_limit - v_count, 0));
end $$;

-- Utilisations restantes aujourd'hui pour chaque outil (affichage)
create or replace function public.tool_quota()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_limit int;
  v_pro boolean;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select coalesce(a.plan = 'pro' and (a.plan_until is null or a.plan_until >= current_date) and not a.suspended, false)
    into v_pro from accounts a where a.user_id = auth.uid();
  select free_daily_tool_uses into v_limit from app_settings where id = 1;
  v_limit := coalesce(v_limit, 3);
  return json_build_object(
    'pro', coalesce(v_pro, false),
    'limit', v_limit,
    'remaining', (
      select json_object_agg(t, greatest(v_limit - coalesce(u.count, 0), 0))
      from unnest(array['scanner','photo','pdf','video','studio','pdftools','documents','portfolio']) t
      left join tool_usage u on u.user_id = auth.uid() and u.tool = t and u.day = local_today()
    )
  );
end $$;

-- Statistiques d'usage des outils pour l'administration
create or replace function public.admin_tool_stats()
returns table (tool text, today bigint, days7 bigint, days30 bigint, users30 bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return query
  select t,
    coalesce(sum(u.count) filter (where u.day = local_today()), 0),
    coalesce(sum(u.count) filter (where u.day > local_today() - 7), 0),
    coalesce(sum(u.count) filter (where u.day > local_today() - 30), 0),
    count(distinct u.user_id) filter (where u.day > local_today() - 30)
  from unnest(array['scanner','photo','pdf','video','studio','pdftools','documents','portfolio']) t
  left join tool_usage u on u.tool = t
  group by t
  order by t;
end $$;

-- ---------- Sécurité : Row Level Security -------------------------------

alter table public.admins         enable row level security;
alter table public.app_settings   enable row level security;
alter table public.accounts       enable row level security;
alter table public.pro_payments   enable row level security;
alter table public.tool_usage     enable row level security;  -- aucune politique : accès via fonctions uniquement
alter table public.companies      enable row level security;
alter table public.clients        enable row level security;
alter table public.documents      enable row level security;
alter table public.document_lines enable row level security;
alter table public.payments       enable row level security;

drop policy if exists admins_self on public.admins;
create policy admins_self on public.admins for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists settings_read on public.app_settings;
create policy settings_read on public.app_settings for select to anon, authenticated using (true);
drop policy if exists settings_admin on public.app_settings;
create policy settings_admin on public.app_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists accounts_self on public.accounts;
create policy accounts_self on public.accounts for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists pro_payments_self on public.pro_payments;
create policy pro_payments_self on public.pro_payments for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists companies_own on public.companies;
create policy companies_own on public.companies for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists clients_own on public.clients;
create policy clients_own on public.clients for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists documents_own on public.documents;
create policy documents_own on public.documents for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (client_id is null or exists (
      select 1 from public.clients c where c.id = client_id and c.user_id = (select auth.uid())))
  );

drop policy if exists lines_own on public.document_lines;
create policy lines_own on public.document_lines for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

drop policy if exists payments_own on public.payments;
create policy payments_own on public.payments for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.documents d where d.id = document_id and d.user_id = (select auth.uid()))
  );

-- ---------- Droits ------------------------------------------------------

grant usage on schema public to anon, authenticated;
grant select on public.admins, public.app_settings, public.accounts, public.pro_payments to authenticated;
grant select on public.app_settings to anon;
grant update on public.app_settings to authenticated;
grant select, insert, update, delete
  on public.companies, public.clients, public.documents, public.document_lines, public.payments
  to authenticated;

revoke all on function public.get_shared_document(uuid) from public;
grant execute on function public.get_shared_document(uuid) to anon, authenticated;

revoke all on function public.next_doc_number(text) from public, anon;
revoke all on function public.admin_stats() from public, anon;
revoke all on function public.admin_users() from public, anon;
revoke all on function public.admin_set_account(uuid, text, date, boolean) from public, anon;
grant execute on function public.next_doc_number(text) to authenticated;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.my_account() from public, anon;
revoke all on function public.pro_price(int) from public;
grant execute on function public.pro_price(int) to anon, authenticated;
revoke all on function public.start_pro_payment(int) from public, anon;
grant execute on function public.start_pro_payment(int) to authenticated;
revoke all on function public.apply_pro_payment(text, text, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.apply_pro_payment(text, text, numeric, text, text, text) to service_role;
revoke all on function public.admin_pro_payments() from public, anon;
grant execute on function public.admin_pro_payments() to authenticated;
revoke all on function public.use_tool(text) from public, anon;
revoke all on function public.tool_quota() from public, anon;
revoke all on function public.admin_tool_stats() from public, anon;
grant execute on function public.use_tool(text) to authenticated;
grant execute on function public.tool_quota() to authenticated;
grant execute on function public.admin_tool_stats() to authenticated;
grant execute on function public.my_account() to authenticated;
grant execute on function public.admin_stats() to authenticated;
grant execute on function public.admin_users() to authenticated;
grant execute on function public.admin_set_account(uuid, text, date, boolean) to authenticated;

-- ---------- Devenir administrateur -------------------------------------
-- 1. Créez votre compte depuis le portail (page « Mon compte »).
-- 2. Exécutez ensuite (avec votre e-mail) :
--    insert into public.admins (user_id)
--    select id from auth.users where email = 'vous@exemple.com'
--    on conflict do nothing;

-- Recharge la liste des fonctions de l'API (évite l'erreur PGRST202 après une mise à jour)
notify pgrst, 'reload schema';


-- =====================================================================
-- Administration étendue : services activables, maintenance, annonce,
-- journal d'actions, revenus, fiche utilisateur, gestion des admins.
-- =====================================================================

alter table public.app_settings add column if not exists disabled_services text[] not null default '{}';
alter table public.app_settings add column if not exists maintenance boolean not null default false;
alter table public.app_settings add column if not exists maintenance_message text;
alter table public.app_settings add column if not exists announcement text;

create table if not exists public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid,
  admin_email text,
  action text not null,
  target text,
  detail text,
  created_at timestamptz not null default now()
);
alter table public.admin_log enable row level security;  -- aucune politique : accès via fonctions uniquement

-- Raison pour laquelle un service est fermé (null = ouvert)
create or replace function public.service_blocked(p_service text)
returns text language sql stable security definer set search_path = public as $$
  select case when maintenance then 'maintenance'
              when p_service = any(disabled_services) then 'service_off' end
  from app_settings where id = 1;
$$;

create or replace function public.admin_log_event(p_action text, p_target text, p_detail text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  insert into admin_log (admin_id, admin_email, action, target, detail)
  values (auth.uid(), (select email::text from auth.users where id = auth.uid()), p_action, p_target, p_detail);
end $$;

create or replace function public.admin_audit()
returns table (created_at timestamptz, admin_email text, action text, target text, detail text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return query select l.created_at, l.admin_email, l.action, l.target, l.detail
    from admin_log l order by l.created_at desc limit 200;
end $$;

-- Activation manuelle d'un abonnement Pro après un paiement direct (Nita, Amana, etc.)
create or replace function public.admin_manual_payment(p_user uuid, p_months int, p_amount int, p_method text, p_note text)
returns date language plpgsql security definer set search_path = public as $$
declare
  a accounts;
  base date;
  v_until date;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  if p_months not in (1, 3, 6, 12) then raise exception 'Durée invalide'; end if;
  select * into a from accounts where user_id = p_user;
  if a.plan = 'pro' and a.plan_until is null then
    v_until := null;
  else
    base := case when a.plan = 'pro' and a.plan_until >= current_date then a.plan_until else current_date end;
    v_until := base + case when p_months = 12 then 365 else p_months * 30 end;
  end if;
  insert into accounts (user_id, plan, plan_until, suspended, updated_at)
  values (p_user, 'pro', v_until, coalesce(a.suspended, false), now())
  on conflict (user_id) do update set plan = 'pro', plan_until = v_until, updated_at = now();
  insert into pro_payments (user_id, reference, months, amount, status, paid_amount, payment_method, provider_reference, applied, applied_at)
  values (p_user, 'MAN-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 20)), p_months,
          greatest(coalesce(p_amount, 0), 1), 'succeeded', greatest(coalesce(p_amount, 0), 0),
          coalesce(nullif(p_method, ''), 'Direct'), nullif(p_note, ''), true, now());
  if coalesce(p_amount, 0) > 0 then perform grant_referral_reward(p_user); end if;
  perform admin_log_event('paiement manuel', (select email::text from auth.users where id = p_user),
    format('%s mois, %s FCFA, %s', p_months, coalesce(p_amount, 0), coalesce(nullif(p_method, ''), 'Direct')));
  return v_until;
end $$;

-- Vue d'ensemble : revenus, inscriptions et usage sur 12 mois / 30 jours
create or replace function public.admin_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  v_months json; v_signups json; v_uses json;
  v_price int; v_pro int; v_users int;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select json_agg(json_build_object('m', to_char(m, 'YYYY-MM'),
      'revenue', coalesce((select sum(coalesce(p.paid_amount, p.amount)) from pro_payments p
                           where p.status = 'succeeded' and date_trunc('month', p.created_at) = m), 0),
      'payments', (select count(*) from pro_payments p where p.status = 'succeeded' and date_trunc('month', p.created_at) = m),
      'signups', (select count(*) from auth.users u where date_trunc('month', u.created_at) = m)) order by m)
    into v_months
    from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m;
  select json_agg(json_build_object('d', d::date,
      'n', (select count(*) from auth.users u where (u.created_at at time zone 'Africa/Niamey')::date = d::date)) order by d)
    into v_signups from generate_series(local_today() - 29, local_today(), interval '1 day') d;
  select json_agg(json_build_object('d', d::date,
      'n', coalesce((select sum(t.count) from tool_usage t where t.day = d::date), 0)) order by d)
    into v_uses from generate_series(local_today() - 29, local_today(), interval '1 day') d;
  select pro_monthly_price into v_price from app_settings where id = 1;
  select count(*) into v_pro from accounts where plan = 'pro' and (plan_until is null or plan_until >= current_date);
  select count(*) into v_users from auth.users;
  return json_build_object(
    'revenue_total', (select coalesce(sum(coalesce(paid_amount, amount)), 0) from pro_payments where status = 'succeeded'),
    'revenue_month', (select coalesce(sum(coalesce(paid_amount, amount)), 0) from pro_payments
                        where status = 'succeeded' and created_at >= date_trunc('month', now())),
    'revenue_prev',  (select coalesce(sum(coalesce(paid_amount, amount)), 0) from pro_payments
                        where status = 'succeeded' and created_at >= date_trunc('month', now()) - interval '1 month'
                          and created_at < date_trunc('month', now())),
    'payments_failed', (select count(*) from pro_payments where status = 'failed' and created_at >= now() - interval '30 days'),
    'payments_open',   (select count(*) from pro_payments where status in ('initiated','pending') and created_at >= now() - interval '2 days'),
    'mrr', v_pro * coalesce(v_price, 0),
    'conversion', case when v_users > 0 then round(v_pro::numeric * 100 / v_users, 1) else 0 end,
    'caisse_merchants', (select count(distinct user_id) from caisse_sales where created_at >= now() - interval '30 days'),
    'onboarding', json_build_object(
      'new30', (select count(*) from auth.users where created_at >= now() - interval '30 days'),
      'completed', (select count(*) from auth.users where created_at >= now() - interval '30 days' and raw_user_meta_data->>'onboarding' = 'completed'),
      'skipped', (select count(*) from auth.users where created_at >= now() - interval '30 days' and raw_user_meta_data->>'onboarding' = 'skipped'),
      'tours', (select coalesce(json_object_agg(t, n), '{}'::json) from (
                  select tt as t, count(*) as n from auth.users u,
                    jsonb_array_elements_text(case when jsonb_typeof(u.raw_user_meta_data->'tours') = 'array' then u.raw_user_meta_data->'tours' else '[]'::jsonb end) tt
                  where u.created_at >= now() - interval '30 days' group by tt) x)),
    'referrals', (select count(*) from referrals),
    'referrals_rewarded', (select count(*) from referrals where rewarded_at is not null),
    'uses_today', (select coalesce(sum(count), 0) from tool_usage where day = local_today()),
    'active_today', (select count(distinct user_id) from tool_usage where day = local_today()),
    'months', v_months, 'signups', v_signups, 'uses', v_uses
  );
end $$;

-- Fiche détaillée d'un utilisateur
create or replace function public.admin_user_detail(p_user uuid)
returns json language plpgsql stable security definer set search_path = public as $$
declare r json;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select json_build_object(
    'email', u.email, 'created_at', u.created_at, 'last_sign_in_at', u.last_sign_in_at,
    'company', c.name, 'phone', c.phone,
    'plan', coalesce(a.plan, 'gratuit'), 'plan_until', a.plan_until, 'suspended', coalesce(a.suspended, false),
    'docs', coalesce((select json_object_agg(k, n) from (select kind k, count(*) n from documents d where d.user_id = u.id group by kind) x), '{}'::json),
    'tools', coalesce((select json_agg(json_build_object('tool', tool, 'n30', n30, 'last', last_day) order by n30 desc)
                       from (select tool, sum(count) filter (where day > local_today() - 30) n30, max(day) last_day
                             from tool_usage t where t.user_id = u.id group by tool) y), '[]'::json),
    'payments', coalesce((select json_agg(json_build_object('created_at', created_at, 'months', months, 'amount', coalesce(paid_amount, amount),
                          'status', status, 'method', payment_method, 'reference', reference) order by created_at desc)
                          from pro_payments p where p.user_id = u.id), '[]'::json),
    'log', coalesce((select json_agg(json_build_object('created_at', created_at, 'admin', admin_email, 'action', action, 'detail', detail) order by created_at desc)
                     from (select * from admin_log l where l.target = u.email::text order by l.created_at desc limit 20) z), '[]'::json)
  ) into r
  from auth.users u
  left join companies c on c.user_id = u.id
  left join accounts a on a.user_id = u.id
  where u.id = p_user;
  return r;
end $$;

-- Gestion des administrateurs
create or replace function public.admin_admins()
returns table (user_id uuid, email text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  return query select a.user_id, u.email::text, a.created_at
    from admins a join auth.users u on u.id = a.user_id order by a.created_at;
end $$;

create or replace function public.admin_add_admin(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select id into v_id from auth.users where lower(email) = lower(trim(p_email));
  if v_id is null then raise exception 'Aucun compte avec cet e-mail. La personne doit d''abord s''inscrire.'; end if;
  insert into admins (user_id) values (v_id) on conflict do nothing;
  perform admin_log_event('admin ajouté', lower(trim(p_email)), null);
end $$;

create or replace function public.admin_remove_admin(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  if p_user = auth.uid() then raise exception 'Vous ne pouvez pas vous retirer vous-même.'; end if;
  perform admin_log_event('admin retiré', (select email::text from auth.users where id = p_user), null);
  delete from admins where user_id = p_user;
end $$;


-- =====================================================================
-- Parrainage : l'invité reçoit des jours Pro à l'inscription, le parrain
-- en reçoit quand l'invité effectue son premier paiement.
-- =====================================================================

alter table public.app_settings add column if not exists referral_referrer_days int not null default 30 check (referral_referrer_days >= 0);
alter table public.app_settings add column if not exists referral_invitee_days int not null default 3 check (referral_invitee_days >= 0);

create table if not exists public.referral_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique
);
create table if not exists public.referrals (
  referred_id uuid primary key references auth.users(id) on delete cascade,
  referrer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  rewarded_at timestamptz
);
create index if not exists referrals_referrer_idx on public.referrals(referrer_id);
alter table public.referral_codes enable row level security;  -- accès via fonctions uniquement
alter table public.referrals      enable row level security;

-- Ajoute des jours Pro (interne, jamais appelée par le navigateur)
create or replace function public.extend_pro(p_user uuid, p_days int)
returns void language plpgsql security definer set search_path = public as $$
declare a accounts; v_until date;
begin
  if coalesce(p_days, 0) <= 0 then return; end if;
  select * into a from accounts where user_id = p_user for update;
  if a.plan = 'pro' and a.plan_until is null then return; end if;  -- Pro sans fin : rien à ajouter
  v_until := greatest(current_date, coalesce(case when a.plan = 'pro' then a.plan_until end, current_date)) + p_days;
  insert into accounts (user_id, plan, plan_until, updated_at) values (p_user, 'pro', v_until, now())
  on conflict (user_id) do update set plan = 'pro', plan_until = v_until, updated_at = now();
end $$;

create or replace function public.grant_referral_reward(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare r referrals; v_days int;
begin
  select * into r from referrals where referred_id = p_user and rewarded_at is null for update;
  if not found then return; end if;
  select referral_referrer_days into v_days from app_settings where id = 1;
  perform extend_pro(r.referrer_id, coalesce(v_days, 30));
  update referrals set rewarded_at = now() where referred_id = p_user;
end $$;

-- Code de parrainage de l'utilisateur connecté (créé au premier appel) et ses résultats
create or replace function public.my_referral()
returns json language plpgsql security definer set search_path = public as $$
declare v_code text; s app_settings;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  select code into v_code from referral_codes where user_id = auth.uid();
  while v_code is null loop
    begin
      v_code := upper(substr(md5(random()::text || auth.uid()::text || clock_timestamp()::text), 1, 8));
      insert into referral_codes (user_id, code) values (auth.uid(), v_code)
        on conflict (user_id) do update set code = referral_codes.code returning code into v_code;
    exception when unique_violation then v_code := null;
    end;
  end loop;
  select * into s from app_settings where id = 1;
  return json_build_object(
    'code', v_code,
    'invited', (select count(*) from referrals where referrer_id = auth.uid()),
    'rewarded', (select count(*) from referrals where referrer_id = auth.uid() and rewarded_at is not null),
    'referrer_days', s.referral_referrer_days,
    'invitee_days', s.referral_invitee_days
  );
end $$;

-- Appelée une seule fois par le nouvel utilisateur, avec le code reçu dans le lien d'invitation
create or replace function public.claim_referral(p_code text)
returns json language plpgsql security definer set search_path = public as $$
declare v_ref uuid; v_created timestamptz; v_days int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  if exists (select 1 from referrals where referred_id = auth.uid()) then
    return json_build_object('ok', false, 'reason', 'deja');
  end if;
  select user_id into v_ref from referral_codes where code = upper(trim(p_code));
  if v_ref is null then return json_build_object('ok', false, 'reason', 'inconnu'); end if;
  if v_ref = auth.uid() then return json_build_object('ok', false, 'reason', 'soi'); end if;
  select created_at into v_created from auth.users where id = auth.uid();
  if v_created < now() - interval '3 days' then return json_build_object('ok', false, 'reason', 'ancien'); end if;
  insert into referrals (referred_id, referrer_id) values (auth.uid(), v_ref);
  select referral_invitee_days into v_days from app_settings where id = 1;
  perform extend_pro(auth.uid(), coalesce(v_days, 3));
  return json_build_object('ok', true, 'days', coalesce(v_days, 3));
end $$;

revoke all on function public.extend_pro(uuid, int) from public, anon, authenticated;
revoke all on function public.grant_referral_reward(uuid) from public, anon, authenticated;
revoke all on function public.my_referral() from public, anon;
revoke all on function public.claim_referral(text) from public, anon;
grant execute on function public.my_referral() to authenticated;
grant execute on function public.claim_referral(text) to authenticated;
notify pgrst, 'reload schema';


-- =====================================================================
-- Caisse et stock : données enregistrées sur le compte (synchronisées
-- entre appareils). Chaque utilisateur ne voit que ses propres lignes.
-- =====================================================================

create table if not exists public.caisse_shops (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (length(name) <= 120),
  updated_at timestamptz not null default now()
);
create table if not exists public.caisse_products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(name) between 1 and 120),
  price int not null default 0 check (price >= 0),
  cost int not null default 0 check (cost >= 0),
  stock int not null default 0 check (stock >= 0),
  min_stock int not null default 0 check (min_stock >= 0),
  track boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists caisse_products_user_idx on public.caisse_products(user_id);
create table if not exists public.caisse_sales (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  total int not null check (total >= 0),
  mode text not null check (mode in ('cash','mobile','credit')),
  client text not null default '' check (length(client) <= 120),
  paid boolean not null default true,
  paid_at timestamptz,
  lines jsonb not null default '[]'
);
create index if not exists caisse_sales_user_idx on public.caisse_sales(user_id, created_at desc);
create table if not exists public.caisse_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  spent_at timestamptz not null default now(),
  label text not null check (length(label) between 1 and 160),
  amount int not null check (amount > 0)
);
create index if not exists caisse_expenses_user_idx on public.caisse_expenses(user_id, spent_at desc);

alter table public.caisse_shops    enable row level security;
alter table public.caisse_products enable row level security;
alter table public.caisse_sales    enable row level security;
alter table public.caisse_expenses enable row level security;
drop policy if exists caisse_shops_own on public.caisse_shops;
create policy caisse_shops_own on public.caisse_shops for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists caisse_products_own on public.caisse_products;
create policy caisse_products_own on public.caisse_products for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists caisse_sales_own on public.caisse_sales;
create policy caisse_sales_own on public.caisse_sales for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists caisse_expenses_own on public.caisse_expenses;
create policy caisse_expenses_own on public.caisse_expenses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Service fermé ou compte suspendu : plus d'écriture
create or replace function public.caisse_check(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v text;
begin
  v := service_blocked('caisse');
  if v is not null and not is_admin() then raise exception 'Ce service est momentanément indisponible.'; end if;
  if exists (select 1 from accounts where user_id = p_user and suspended) then
    raise exception 'Compte suspendu. Contactez le support.';
  end if;
end $$;
create or replace function public.caisse_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform caisse_check(new.user_id);
  return new;
end $$;
drop trigger if exists caisse_products_guard on public.caisse_products;
create trigger caisse_products_guard before insert or update on public.caisse_products for each row execute function public.caisse_guard();
drop trigger if exists caisse_sales_guard on public.caisse_sales;
create trigger caisse_sales_guard before insert or update on public.caisse_sales for each row execute function public.caisse_guard();
drop trigger if exists caisse_expenses_guard on public.caisse_expenses;
create trigger caisse_expenses_guard before insert or update on public.caisse_expenses for each row execute function public.caisse_guard();

-- Vente atomique : prix et stock vérifiés côté serveur, impossible de vendre plus que le stock
create or replace function public.caisse_record_sale(p_lines jsonb, p_mode text, p_client text)
returns json language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_total int := 0;
  v_lines jsonb := '[]'::jsonb;
  l record;
  p caisse_products;
  v_id uuid;
  v_at timestamptz;
begin
  if v_uid is null then raise exception 'Connexion requise'; end if;
  perform caisse_check(v_uid);
  if p_mode not in ('cash','mobile','credit') then raise exception 'Mode de paiement invalide'; end if;
  if p_mode = 'credit' and btrim(coalesce(p_client, '')) = '' then raise exception 'Nom du client obligatoire pour un crédit'; end if;
  for l in select (e->>'pid')::uuid as pid, (e->>'qty')::int as qty from jsonb_array_elements(p_lines) e loop
    if l.qty is null or l.qty <= 0 then raise exception 'Quantité invalide'; end if;
    select * into p from caisse_products where id = l.pid and user_id = v_uid for update;
    if not found then raise exception 'Produit introuvable'; end if;
    if p.track and p.stock < l.qty then raise exception 'Stock insuffisant pour %', p.name; end if;
    if p.track then update caisse_products set stock = stock - l.qty where id = p.id; end if;
    v_total := v_total + p.price * l.qty;
    v_lines := v_lines || jsonb_build_object('pid', p.id, 'name', p.name, 'price', p.price, 'cost', p.cost, 'qty', l.qty);
  end loop;
  if jsonb_array_length(v_lines) = 0 then raise exception 'Ticket vide'; end if;
  insert into caisse_sales (user_id, total, mode, client, paid, paid_at, lines)
  values (v_uid, v_total, p_mode, left(btrim(coalesce(p_client, '')), 120), p_mode <> 'credit',
          case when p_mode <> 'credit' then now() end, v_lines)
  returning id, created_at into v_id, v_at;
  return json_build_object('id', v_id, 't', v_at, 'total', v_total, 'lines', v_lines,
    'stock', (select coalesce(json_object_agg(id::text, stock), '{}'::json) from caisse_products
              where user_id = v_uid and id in (select (e->>'pid')::uuid from jsonb_array_elements(p_lines) e)));
end $$;

create or replace function public.caisse_adjust_stock(p_id uuid, p_delta int)
returns int language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  perform caisse_check(auth.uid());
  update caisse_products set stock = greatest(0, stock + p_delta) where id = p_id and user_id = auth.uid() returning stock into v;
  if v is null then raise exception 'Produit introuvable'; end if;
  return v;
end $$;

-- Efface les données de caisse de l'utilisateur connecté (utilisé avant une restauration)
create or replace function public.caisse_wipe()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise'; end if;
  delete from caisse_sales where user_id = auth.uid();
  delete from caisse_expenses where user_id = auth.uid();
  delete from caisse_products where user_id = auth.uid();
end $$;

-- Administration : vue agrégée par commerçant (jamais les noms des clients ni le détail des tickets)
create or replace function public.admin_caisse_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare v_rows json;
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  select coalesce(json_agg(r order by r.revenue30 desc, r.products desc), '[]'::json) into v_rows from (
    select u.id as user_id, u.email::text as email, coalesce(sh.name, '') as shop,
      (select count(*) from caisse_products p where p.user_id = u.id) as products,
      (select count(*) from caisse_sales s where s.user_id = u.id and s.created_at >= now() - interval '30 days') as sales30,
      (select coalesce(sum(s.total), 0) from caisse_sales s where s.user_id = u.id and s.created_at >= now() - interval '30 days') as revenue30,
      (select coalesce(sum(x.amount), 0) from caisse_expenses x where x.user_id = u.id and x.spent_at >= now() - interval '30 days') as expenses30,
      (select coalesce(sum(s.total), 0) from caisse_sales s where s.user_id = u.id and not s.paid) as credit_open,
      (select max(s.created_at) from caisse_sales s where s.user_id = u.id) as last_sale,
      (select count(*) from caisse_sales s where s.user_id = u.id) as sales_total
    from auth.users u
    left join caisse_shops sh on sh.user_id = u.id
    where exists (select 1 from caisse_products p where p.user_id = u.id)
       or exists (select 1 from caisse_sales s where s.user_id = u.id)
       or exists (select 1 from caisse_expenses x where x.user_id = u.id)
  ) r;
  return json_build_object(
    'merchants', (select count(*) from (select user_id from caisse_products union select user_id from caisse_sales union select user_id from caisse_expenses) m),
    'active30', (select count(distinct user_id) from caisse_sales where created_at >= now() - interval '30 days'),
    'sales30', (select count(*) from caisse_sales where created_at >= now() - interval '30 days'),
    'volume30', (select coalesce(sum(total), 0) from caisse_sales where created_at >= now() - interval '30 days'),
    'products', (select count(*) from caisse_products),
    'rows', v_rows);
end $$;

create or replace function public.admin_caisse_purge(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Accès refusé'; end if;
  perform admin_log_event('caisse purgée', (select email::text from auth.users where id = p_user), null);
  delete from caisse_sales where user_id = p_user;
  delete from caisse_expenses where user_id = p_user;
  delete from caisse_products where user_id = p_user;
  delete from caisse_shops where user_id = p_user;
end $$;

revoke all on function public.caisse_check(uuid) from public, anon, authenticated;
revoke all on function public.caisse_record_sale(jsonb, text, text) from public, anon;
revoke all on function public.caisse_adjust_stock(uuid, int) from public, anon;
revoke all on function public.caisse_wipe() from public, anon;
revoke all on function public.admin_caisse_overview() from public, anon;
revoke all on function public.admin_caisse_purge(uuid) from public, anon;
grant execute on function public.caisse_record_sale(jsonb, text, text) to authenticated;
grant execute on function public.caisse_adjust_stock(uuid, int) to authenticated;
grant execute on function public.caisse_wipe() to authenticated;
grant execute on function public.admin_caisse_overview() to authenticated;
grant execute on function public.admin_caisse_purge(uuid) to authenticated;
notify pgrst, 'reload schema';


-- Connexion avec Google / Apple : les boutons n'apparaissent que si l'administrateur les active
-- (après avoir configuré le fournisseur dans Supabase → Authentication → Providers).
alter table public.app_settings add column if not exists auth_google boolean not null default false;
alter table public.app_settings add column if not exists auth_apple boolean not null default false;
notify pgrst, 'reload schema';
