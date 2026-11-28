-- ManaSystems v2 – Cefia Sécurité
-- Schéma complet (base neuve). À coller dans Supabase > SQL Editor, puis « Run ».
-- Les comptes déjà créés sont conservés ; le premier compte créé devient administrateur.
-- Le script peut être relancé sans perte de données (il ne recrée que ce qui manque).

create extension if not exists pgcrypto;

-- ============ Nettoyage de la version 1 ============
do $$ begin
  if to_regclass('public.agents') is not null or to_regclass('public.occ') is not null then
    drop table if exists public.positions, public.alerts, public.invoices, public.reports, public.interventions,
      public.logs, public.occ, public.missions, public.sites, public.clients, public.partners cascade;
    alter table if exists public.profiles drop column if exists agent_id;
    drop table if exists public.agents cascade;
    drop function if exists public.my_agent() cascade;
  end if;
end $$;

-- ============ Utilisateurs ============
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  email text,
  full_name text,
  role text not null default 'en_attente',
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check
  check (role in ('en_attente','agent','technicien','exploitant','admin'));
alter table public.profiles
  add column if not exists phone text,
  add column if not exists active boolean not null default true,
  add column if not exists color text,
  add column if not exists availability text not null default 'indisponible',
  add column if not exists last_seen timestamptz,
  add column if not exists last_lat double precision,
  add column if not exists last_lng double precision,
  add column if not exists card_no text,
  add column if not exists card_exp date,
  add column if not exists quals text,
  add column if not exists partner_id uuid;

-- ============ Fonctions d'aide (sécurité) ============
create or replace function public.my_role() returns text language sql stable security definer set search_path=public as
$$ select coalesce((select role from public.profiles where id = auth.uid() and active), 'aucun') $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path=public as
$$ select public.my_role() in ('admin','exploitant') $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select public.my_role() = 'admin' $$;
create or replace function public.is_member() returns boolean language sql stable security definer set search_path=public as
$$ select public.my_role() in ('admin','exploitant','agent','technicien') $$;

-- Création automatique de la fiche utilisateur à l'inscription
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into public.profiles(id, email, full_name, phone, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', ''), new.raw_user_meta_data->>'phone',
          case when exists(select 1 from public.profiles) then 'en_attente' else 'admin' end)
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Un non-administrateur ne peut modifier que ses coordonnées et sa disponibilité
create or replace function public.guard_profile() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;  -- éditeur SQL ou administrateur
  if new.role is distinct from old.role or new.active is distinct from old.active or new.partner_id is distinct from old.partner_id then
    raise exception 'Seul un administrateur peut modifier le rôle ou l''état d''un utilisateur';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

-- ============ Paramètres de la société ============
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  company_name text default 'CEFIA SÉCURITÉ',
  company_phone text, company_email text, company_address text, company_siret text,
  report_emails text,
  report_validation text not null default 'auto' check (report_validation in ('auto','manuelle')),
  dispo_auto boolean not null default false,
  motifs jsonb not null default '["Intrusion","Intrusion avec vidéo","Absence de mise en service","Absence de tests","Agression / Assistance","Agression / Hold-up","Arrêt anormal du système d''alarme","Autoprotection","Autre","Batterie faible","Bris de glace","Contrainte (code)","Coupure CA (coupure électrique)","Coupure GSM/GPRS","Coupure IP","Coupure RTC","Identification","Intrusion LDV+","Intrusion LDV-","Intrusion sans LDV","Incendie","Incident température","Prise de clés","Prise de consignes","Prise de moyens d''accès","Reconnaissance","Reconnaissance en urgence","Restitution de moyens d''accès","Retour de clés","Ronde aléatoire","Ronde de fermeture","Ronde d''ouverture","Ronde programmée","Sabotage / Brouillage","Supervision","Ronde de sécurité"]',
  mission_types jsonb not null default '["Ronde d''inspection","Ronde de fermeture","Ouverture de site","Gardiennage","Gardiennage agent cynophile","SSIAP 1","SSIAP 2","SSIAP 3","Agent de sécurité magasin","Agent de sécurité événementiel","Levée de doute","Autre"]',
  tech_motifs jsonb not null default '["Maintenance préventive","Dépannage","Installation","Mise en service","Audit / visite technique","Remplacement de matériel","Autre"]',
  site_types jsonb not null default '["Bureaux","Entrepôt / logistique","Industrie","Commerce","Chantier","Résidence","Établissement scolaire","Santé","Parking","Autre"]',
  default_model_imm uuid, default_model_prog uuid, default_model_tech uuid,
  motif_models jsonb not null default '{}', type_models jsonb not null default '{}',
  updated_at timestamptz default now()
);
insert into public.settings(id) values (1) on conflict do nothing;

-- ============ Sociétés partenaires (clients, télésurveilleurs, sous-traitants…) ============
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'client',  -- client, telesurveilleur, donneur_ordre, sous_traitant, autre
  contact text, phone text, email text, address text, notes text,
  rate_imm numeric not null default 0,   -- tarif HT par mission immédiate
  rate_hour numeric not null default 0,  -- tarif HT de l'heure (missions programmées)
  rate_tech numeric not null default 0,  -- tarif HT par intervention technique
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_partner_fk;
alter table public.profiles add constraint profiles_partner_fk foreign key (partner_id) references public.partners on delete set null;

create table if not exists public.site_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null, color text default '#22428b',
  created_at timestamptz not null default now()
);

-- ============ Sites ============
create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  teletrans text,                -- n° télétransmetteur (plusieurs possibles, séparés par des virgules)
  name text not null,
  address text, lat double precision, lng double precision,
  loc_mode text default 'adresse',
  stype text,
  group_id uuid references public.site_groups on delete set null,
  client_id uuid references public.partners on delete set null,
  tls_id uuid references public.partners on delete set null,
  orderer_id uuid references public.partners on delete set null,
  client_code text, order_ref text, tags text,
  access_info text, issues_info text, notes text,
  ronde_ext boolean, ronde_int boolean, instructions text,
  max_arrival int, perimeter int default 300,
  contacts jsonb not null default '[]',
  docs jsonb not null default '[]',
  agents jsonb not null default '[]',   -- intervenants habilités (ids utilisateurs)
  active boolean not null default true,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.access_means (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  pouch text, kind text not null default 'Clé', brand text, ref text, seal text,
  location text default 'Embarqué', code text, notes text,
  photo text, place_photo text, active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.systems (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  kind text not null default 'Alarme', name text, ref text, teletrans text,
  temporary boolean not null default false, brand text, model text, tech_info text,
  transmissions jsonb not null default '[]',
  created_at timestamptz not null default now()
);

create table if not exists public.round_courses (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites on delete cascade,
  name text not null, notes text,
  points jsonb not null default '[]',   -- [{id, name, code, consigne}]
  created_at timestamptz not null default now()
);

-- ============ Modèles de rapport ============
create table if not exists public.report_models (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  questions jsonb not null default '[]',  -- [{id, label, type: oui_non|choix|multi|texte|nombre, options:[]}]
  created_at timestamptz not null default now()
);
insert into public.report_models(name, questions) select * from (values ('Rapport standard', '[
 {"id":"q1","label":"Site correctement clôturé / fermé ?","type":"oui_non"},
 {"id":"q2","label":"État de l''alarme","type":"choix","options":["Armée","Désarmée","En défaut","Non concerné"]},
 {"id":"q3","label":"Effraction constatée","type":"oui_non"},
 {"id":"q4","label":"Présence de véhicules et engins","type":"oui_non"},
 {"id":"q5","label":"Présence humaine externe","type":"oui_non"},
 {"id":"q6","label":"Présence humaine résident","type":"oui_non"},
 {"id":"q7","label":"Ronde extérieure","type":"oui_non"},
 {"id":"q8","label":"Ronde intérieure de l''enceinte du site","type":"oui_non"},
 {"id":"q9","label":"Ronde intérieure du / des bâtiments","type":"oui_non"},
 {"id":"q10","label":"Récupération de moyen d''accès","type":"oui_non"},
 {"id":"q11","label":"Autres action(s) réalisée(s)","type":"multi","options":["Appel centre de télésurveillance","Appel client","Appel forces de l''ordre","Appel pompiers","Fermeture du site","Remise en service alarme","Photos","Gardiennage mis en place"]}
]'::jsonb), ('Rapport intervention technique', '[
 {"id":"t1","label":"Système concerné accessible","type":"oui_non"},
 {"id":"t2","label":"Travaux réalisés","type":"multi","options":["Diagnostic","Remplacement de pièce","Réglage / paramétrage","Test de transmission","Nettoyage","Mise à jour"]},
 {"id":"t3","label":"Système opérationnel au départ","type":"oui_non"},
 {"id":"t4","label":"Intervention à prévoir","type":"oui_non"}
]'::jsonb)) v(name, questions) where not exists (select 1 from public.report_models);
update public.settings set
  default_model_imm  = (select id from public.report_models where name='Rapport standard'),
  default_model_prog = (select id from public.report_models where name='Rapport standard'),
  default_model_tech = (select id from public.report_models where name='Rapport intervention technique')
where id = 1 and default_model_imm is null;

-- ============ Missions (immédiates, programmées, techniques) ============
create table if not exists public.missions (
  id uuid primary key default gen_random_uuid(),
  num bigint generated by default as identity (start with 10000001) unique,
  category text not null default 'immediate' check (category in ('immediate','programmee','technique')),
  motif text,                     -- motif (immédiate / technique) ou type (programmée)
  site_id uuid references public.sites on delete set null,
  system_id uuid references public.systems on delete set null,
  course_id uuid references public.round_courses on delete set null,
  agent_id uuid references public.profiles on delete set null,
  orderer_id uuid references public.partners on delete set null,
  order_ref text,
  status text not null default 'non_affectee' check (status in ('non_affectee','affectee','en_route','sur_place','terminee','a_valider','cloturee','annulee')),
  tls_alarm_at timestamptz,
  planned_at timestamptz,
  duration_min int,
  start_window_min int,
  series_id uuid,
  memo_agent text, memo_cogi text, memo_client text,
  perimeter_km int default 50,
  assigned_at timestamptz, enroute_at timestamptz, onsite_at timestamptz,
  done_at timestamptz, closed_at timestamptz, cancelled_at timestamptz, report_sent_at timestamptz,
  onsite_lat double precision, onsite_lng double precision, onsite_dist int,
  report_model_id uuid references public.report_models on delete set null,
  answers jsonb not null default '{}',
  agent_report text, synthesis text,
  photos jsonb not null default '[]',      -- [{url, ts}]
  checkpoints jsonb not null default '[]', -- [{point, name, ts, lat, lng}]
  cancel_reason text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists missions_status_idx on public.missions (status);
create index if not exists missions_planned_idx on public.missions (planned_at);
create index if not exists missions_agent_idx on public.missions (agent_id);
create index if not exists missions_site_idx on public.missions (site_id);

create table if not exists public.mission_events (
  id bigint generated always as identity primary key,
  mission_id uuid not null references public.missions on delete cascade,
  ts timestamptz not null default now(),
  actor uuid default auth.uid(),
  label text not null
);

-- Contrôle des changements de mission + historique automatique
create or replace function public.mission_flow() returns trigger language plpgsql security definer set search_path=public as $$
declare v text; lbl text;
begin
  if tg_op = 'INSERT' then
    if new.agent_id is not null and new.status = 'non_affectee' then new.status := 'affectee'; new.assigned_at := now(); end if;
    return new;
  end if;
  if auth.uid() is not null and not public.is_staff() then
    -- un agent / technicien ne modifie que l'avancement et le rapport de SES missions
    if new.site_id is distinct from old.site_id or new.category is distinct from old.category or new.motif is distinct from old.motif
       or new.planned_at is distinct from old.planned_at or new.order_ref is distinct from old.order_ref
       or new.memo_cogi is distinct from old.memo_cogi or new.memo_client is distinct from old.memo_client then
      raise exception 'Modification réservée au PC';
    end if;
    if old.agent_id is null and new.agent_id = auth.uid() and old.status = 'non_affectee' then
      new.status := 'affectee';  -- l'agent accepte une mission libre
    elsif new.agent_id is distinct from old.agent_id then
      raise exception 'Affectation réservée au PC';
    end if;
    if old.status in ('terminee','a_valider','cloturee','annulee') then
      if new.status is distinct from old.status or new.answers is distinct from old.answers then raise exception 'Mission déjà terminée'; end if;
    end if;
    if new.status not in ('affectee','en_route','sur_place','terminee') and new.status is distinct from old.status then
      raise exception 'Statut non autorisé';
    end if;
  end if;
  -- horodatages
  if new.agent_id is distinct from old.agent_id and new.agent_id is not null then
    new.assigned_at := now();
    if new.status = 'non_affectee' then new.status := 'affectee'; end if;
  end if;
  if new.agent_id is null and old.agent_id is not null and new.status in ('affectee','en_route','sur_place') then new.status := 'non_affectee'; end if;
  if new.status is distinct from old.status then
    case new.status
      when 'en_route' then new.enroute_at := coalesce(new.enroute_at, now());
      when 'sur_place' then new.onsite_at := coalesce(new.onsite_at, now());
      when 'terminee' then new.done_at := coalesce(new.done_at, now());
      when 'cloturee' then new.closed_at := now(); new.done_at := coalesce(new.done_at, now());
      when 'annulee' then new.cancelled_at := now();
      else null;
    end case;
    -- fin de mission par l'agent : validation automatique ou manuelle du rapport
    if new.status = 'terminee' then
      select report_validation into v from public.settings where id = 1;
      if coalesce(v,'auto') = 'auto' then new.status := 'cloturee'; new.closed_at := now(); else new.status := 'a_valider'; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists mission_flow on public.missions;
create trigger mission_flow before insert or update on public.missions for each row execute function public.mission_flow();

create or replace function public.mission_log() returns trigger language plpgsql security definer set search_path=public as $$
declare who text; l text;
begin
  select coalesce(nullif(full_name,''), email) into who from public.profiles where id = auth.uid();
  if tg_op = 'INSERT' then
    insert into public.mission_events(mission_id, label) values (new.id, 'Création de la mission' || coalesce(' par ' || who, ''));
    if new.agent_id is not null then
      insert into public.mission_events(mission_id, label)
      select new.id, 'Affectée à ' || coalesce(nullif(full_name,''), email) from public.profiles where id = new.agent_id;
    end if;
    return new;
  end if;
  if new.agent_id is distinct from old.agent_id then
    if new.agent_id is null then insert into public.mission_events(mission_id, label) values (new.id, 'Désaffectée' || coalesce(' par ' || who, ''));
    else insert into public.mission_events(mission_id, label)
      select new.id, 'Affectée à ' || coalesce(nullif(full_name,''), email) || coalesce(' par ' || who, '') from public.profiles where id = new.agent_id;
    end if;
  end if;
  if new.status is distinct from old.status and not (new.status = 'affectee' and new.agent_id is distinct from old.agent_id) then
    l := case new.status when 'en_route' then 'En route vers le site' when 'sur_place' then 'Arrivé sur site'
      when 'terminee' then 'Fin de la mission' when 'a_valider' then 'Fin de la mission – rapport à valider'
      when 'cloturee' then 'Mission clôturée' when 'annulee' then 'Mission annulée' || coalesce(' : ' || new.cancel_reason, '')
      when 'affectee' then 'Affectée' when 'non_affectee' then 'Remise en attente d''affectation' else new.status end;
    insert into public.mission_events(mission_id, label) values (new.id, l || coalesce(' (' || who || ')', ''));
  end if;
  if new.report_sent_at is distinct from old.report_sent_at and new.report_sent_at is not null then
    insert into public.mission_events(mission_id, label) values (new.id, 'Envoi du rapport' || coalesce(' par ' || who, ''));
  end if;
  if new.answers is distinct from old.answers and old.status in ('a_valider','cloturee') then
    insert into public.mission_events(mission_id, label) values (new.id, 'Rapport modifié' || coalesce(' par ' || who, ''));
  end if;
  return new;
end $$;
drop trigger if exists mission_log on public.missions;
create trigger mission_log after insert or update on public.missions for each row execute function public.mission_log();

-- ============ Main courante, alertes, positions ============
create table if not exists public.logs (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites on delete set null,
  mission_id uuid references public.missions on delete set null,
  ts timestamptz not null default now(),
  cat text not null default 'Information',
  text text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references public.profiles on delete cascade,
  mission_id uuid references public.missions on delete set null,
  ts timestamptz not null default now(),
  lat double precision, lng double precision,
  kind text not null default 'sos',
  handled_by uuid, handled_at timestamptz
);

create table if not exists public.positions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  mission_id uuid references public.missions on delete set null,
  ts timestamptz not null default now(),
  lat double precision not null, lng double precision not null, acc double precision
);
create index if not exists positions_user_idx on public.positions (user_id, ts);
create index if not exists positions_mission_idx on public.positions (mission_id);

-- position la plus récente recopiée sur la fiche utilisateur (carte en direct)
create or replace function public.pos_last() returns trigger language plpgsql security definer set search_path=public as $$
begin
  update public.profiles set last_lat = new.lat, last_lng = new.lng, last_seen = new.ts where id = new.user_id;
  return new;
end $$;
drop trigger if exists pos_last on public.positions;
create trigger pos_last after insert on public.positions for each row execute function public.pos_last();

-- ============ Règles d'accès (RLS) ============
alter table public.profiles enable row level security;
alter table public.settings enable row level security;
alter table public.partners enable row level security;
alter table public.site_groups enable row level security;
alter table public.sites enable row level security;
alter table public.access_means enable row level security;
alter table public.systems enable row level security;
alter table public.round_courses enable row level security;
alter table public.report_models enable row level security;
alter table public.missions enable row level security;
alter table public.mission_events enable row level security;
alter table public.logs enable row level security;
alter table public.alerts enable row level security;
alter table public.positions enable row level security;

do $$ declare p record; begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;

-- sites visibles par un agent : ceux de ses missions, ou ceux où il est intervenant habilité
create or replace function public.my_site(s uuid) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.missions m where m.site_id = s and (m.agent_id = auth.uid() or (m.status = 'non_affectee' and m.category = 'immediate')))
      or exists(select 1 from public.sites x where x.id = s and x.agents ? auth.uid()::text)
$$;

create policy profiles_r on public.profiles for select using (id = auth.uid() or public.is_member());
create policy profiles_u on public.profiles for update using (id = auth.uid() or public.is_admin());
create policy profiles_d on public.profiles for delete using (public.is_admin());

create policy settings_r on public.settings for select using (public.is_member());
create policy settings_w on public.settings for update using (public.is_admin());

create policy partners_r on public.partners for select using (public.is_member());
create policy partners_w on public.partners for all using (public.is_staff()) with check (public.is_staff());
create policy groups_r on public.site_groups for select using (public.is_member());
create policy groups_w on public.site_groups for all using (public.is_staff()) with check (public.is_staff());

create policy sites_r on public.sites for select using (public.is_staff() or (public.is_member() and public.my_site(id)));
create policy sites_w on public.sites for all using (public.is_staff()) with check (public.is_staff());
create policy am_r on public.access_means for select using (public.is_staff() or (public.is_member() and public.my_site(site_id)));
create policy am_w on public.access_means for all using (public.is_staff()) with check (public.is_staff());
create policy sys_r on public.systems for select using (public.is_staff() or (public.is_member() and public.my_site(site_id)));
create policy sys_w on public.systems for all using (public.is_staff()) with check (public.is_staff());
create policy rc_r on public.round_courses for select using (public.is_staff() or (public.is_member() and public.my_site(site_id)));
create policy rc_w on public.round_courses for all using (public.is_staff()) with check (public.is_staff());

create policy rm_r on public.report_models for select using (public.is_member());
create policy rm_w on public.report_models for all using (public.is_admin()) with check (public.is_admin());

create policy missions_r on public.missions for select using (
  public.is_staff() or agent_id = auth.uid() or (public.is_member() and status = 'non_affectee' and category = 'immediate'));
create policy missions_i on public.missions for insert with check (public.is_staff());
create policy missions_u on public.missions for update using (
  public.is_staff() or agent_id = auth.uid() or (public.is_member() and status = 'non_affectee' and category = 'immediate'));
create policy missions_d on public.missions for delete using (public.is_staff());

create policy me_r on public.mission_events for select using (
  public.is_staff() or exists(select 1 from public.missions m where m.id = mission_id and m.agent_id = auth.uid()));

create policy logs_r on public.logs for select using (public.is_staff() or created_by = auth.uid());
create policy logs_i on public.logs for insert with check (public.is_member() and created_by = auth.uid());
create policy logs_w on public.logs for update using (public.is_staff());
create policy logs_d on public.logs for delete using (public.is_staff());

create policy alerts_r on public.alerts for select using (public.is_staff() or user_id = auth.uid());
create policy alerts_i on public.alerts for insert with check (public.is_member() and user_id = auth.uid());
create policy alerts_u on public.alerts for update using (public.is_staff());

create policy pos_r on public.positions for select using (public.is_staff() or user_id = auth.uid());
create policy pos_i on public.positions for insert with check (public.is_member() and user_id = auth.uid());
create policy pos_d on public.positions for delete using (public.is_admin());

-- ============ Photos (stockage) ============
insert into storage.buckets (id, name, public) values ('media', 'media', true) on conflict (id) do nothing;
drop policy if exists media_r on storage.objects;
drop policy if exists media_i on storage.objects;
drop policy if exists media_d on storage.objects;
create policy media_r on storage.objects for select using (bucket_id = 'media');
create policy media_i on storage.objects for insert to authenticated with check (bucket_id = 'media' and public.is_member());
create policy media_d on storage.objects for delete to authenticated using (bucket_id = 'media' and public.is_staff());

-- ============ Droits d'accès et temps réel ============
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
alter default privileges in schema public grant execute on functions to authenticated;

do $$ declare t text; begin
  foreach t in array array['profiles','missions','mission_events','alerts','logs','sites','settings'] loop
    begin execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then null; when undefined_object then null; end;
  end loop;
end $$;
