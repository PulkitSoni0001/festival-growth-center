-- raw.* = immutable originals (duplicates kept). app.* = editable working copies. v.* = read-only copilot views.
drop schema if exists v cascade;
drop schema if exists fn cascade;
drop schema if exists raw cascade;
drop schema if exists app cascade;
create schema raw; create schema app; create schema fn; create schema v;
create table raw.targets(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', effective_at timestamp not null, identified_external_people_goal int, registration_goal int, unique_external_visitors_goal int, marketing_budget_inr int, target_version text);
create table raw.campaigns(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', campaign_id text not null, campaign_name text not null, channel text, target_audience text, objective text, owner_name text, owner_id text, created_at timestamp, planned_start_at timestamp, planned_end_at timestamp, status text default 'active', budget_inr int, benchmark_campaign_id text, benchmark_showup numeric, bet int, unique(season,campaign_id));
create table raw.daily_marketing(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', activity_id text not null, campaign_id text not null, campaign_name text, owner_name text, owner_id text, activity_date date not null, impressions int default 0, clicks int default 0, reported_reach int default 0, landing_page_sessions int default 0, registration_starts int default 0, marketing_spend_inr int default 0, platform text);
create table raw.people(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', person_id text not null, person_name text, person_type text, first_seen_at timestamp not null, first_touch_source text, first_campaign_id text, first_campaign_name text, owner_name text, owner_id text);
create table raw.interactions(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', interaction_id text not null, person_id text, person_name text, campaign_id text, campaign_name text, owner_name text, owner_id text, occurred_at timestamp not null, event_type text, detail text);
create table raw.registrations(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', registration_id text not null, person_id text, person_name text, campaign_id text, campaign_name text, owner_name text, owner_id text, registered_at timestamp not null);
create table raw.registration_history(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', history_id text not null, registration_id text, person_id text, person_name text, campaign_id text, campaign_name text, owner_name text, owner_id text, effective_at timestamp not null, status text);
create table raw.checkins(rid bigserial primary key, season text not null, provenance text not null default 'user_edit', event_id text not null, person_id text, person_name text, registration_id text, campaign_id text, campaign_name text, owner_name text, owner_id text, occurred_at timestamp not null, result text, verification text, source text);
create table app.targets(like raw.targets including all);
create table app.campaigns(like raw.campaigns including all);
create table app.daily_marketing(like raw.daily_marketing including all);
create table app.people(like raw.people including all);
create table app.interactions(like raw.interactions including all);
create table app.registrations(like raw.registrations including all);
create table app.registration_history(like raw.registration_history including all);
create table app.checkins(like raw.checkins including all);
create table app.tasks(id bigserial primary key, season text not null, title text not null, campaign_id text, owner_name text, due_date date, status text not null default 'todo' check(status in('todo','in_progress','blocked','done')), priority text default 'medium' check(priority in('low','medium','high')), source text default 'manual', rationale text, created_at timestamptz default now(), updated_at timestamptz default now());
create table app.settings(season text primary key, event_start date, event_end date, campaign_start date, default_as_of date, daily_capacity int, person_days_per_visitor numeric, generic_showup numeric, scale_ratio numeric, change_ratio numeric, stop_ratio numeric, min_sample int, stretch_visitors int, notes text);
create table app.audit(id bigserial primary key, at timestamptz default now(), season text, actor text, action text, detail jsonb);
insert into app.settings values
('2025','2025-04-12','2025-04-13','2025-01-20','2025-04-20',null,1.353659,.72,.9,1.25,2.0,30,null,'Historical fictional event. No venue capacity supplied. Pre-event show-up uses a 28% free-event median no-show (PheedLoop) as an ASSUMPTION so no later outcome leaks.'),
('2027','2027-02-13','2027-02-14','2026-12-01','2027-01-10',10000,1.353659,.72,.9,1.25,2.0,30,8700,'SIMULATED season. Capacity, budget and benchmark mapping are ASSUMPTIONS.');
create table app.settings_default as select * from app.settings;
create index on app.people(season,person_id);
create index on app.registrations(season,person_id);
create index on app.registration_history(season,registration_id,effective_at);
create index on app.checkins(season,person_id);
create index on app.daily_marketing(season,campaign_id,activity_date);
