-- Every read goes through these: deduped by stable id, as-of end of day (IST, naive), no later rows visible.
create function fn.cut(d date) returns timestamp language sql immutable as $$ select (d+1)::timestamp $$;
create function fn.dm(s text,d date) returns setof app.daily_marketing language sql stable as $$
 select distinct on(activity_id) * from app.daily_marketing where season=s and activity_date<=d order by activity_id,rid desc $$;
create function fn.ppl(s text,d date) returns setof app.people language sql stable as $$
 select distinct on(person_id) * from app.people where season=s and first_seen_at<fn.cut(d) order by person_id,rid desc $$;
create function fn.hist(s text,d date) returns setof app.registration_history language sql stable as $$
 select distinct on(history_id) * from app.registration_history where season=s and effective_at<fn.cut(d) order by history_id,rid desc $$;
create function fn.inter(s text,d date) returns setof app.interactions language sql stable as $$
 select distinct on(interaction_id) * from app.interactions where season=s and occurred_at<fn.cut(d) order by interaction_id,rid desc $$;
create function fn.chk(s text,d date) returns setof app.checkins language sql stable as $$
 select distinct on(event_id) * from app.checkins where season=s and occurred_at<fn.cut(d) order by event_id,rid desc $$;
create function fn.regs(s text,d date) returns table(registration_id text,person_id text,campaign_id text,registered_at timestamp,current_status text,status_since timestamp,provenance text) language sql stable as $$
 with r as(select distinct on(registration_id) * from app.registrations where season=s and registered_at<fn.cut(d) order by registration_id,rid desc),
 h as(select distinct on(registration_id) x.registration_id,x.status,x.effective_at from fn.hist(s,d) x order by x.registration_id,x.effective_at desc,x.rid desc)
 select r.registration_id,r.person_id,r.campaign_id,r.registered_at,h.status,h.effective_at,r.provenance from r left join h using(registration_id) $$;
create function fn.visitors(s text,d date) returns table(person_id text,campaign_id text,registered boolean,days int,first_admitted_at timestamp) language sql stable as $$
 with p as(select * from fn.ppl(s,d) where person_type='external'),
 c as(select * from fn.chk(s,d) where result='admitted' and verification='verified'),
 r as(select distinct x.person_id from fn.regs(s,d) x)
 select p.person_id,p.first_campaign_id,(r.person_id is not null),count(distinct c.occurred_at::date)::int,min(c.occurred_at)
 from c join p on p.person_id=c.person_id left join r on r.person_id=p.person_id group by 1,2,3 $$;
create function fn.campaign_base(s text,d date) returns table(campaign_id text,campaign_name text,channel text,owner_name text,status text,budget_inr int,bet int,benchmark_campaign_id text,benchmark_showup numeric,spend bigint,impressions bigint,clicks bigint,sessions bigint,form_starts bigint,leads bigint,registered bigint,confirmed bigint,cancelled bigint,waitlisted bigint,interested bigint,visitors bigint,confirmed_attended bigint) language sql stable as $$
 with m as(select x.campaign_id cid,sum(x.marketing_spend_inr) spend,sum(x.impressions) i,sum(x.clicks) c,sum(x.landing_page_sessions) ss,sum(x.registration_starts) st from fn.dm(s,d) x group by 1),
 p as(select * from fn.ppl(s,d) where person_type='external'),
 l as(select first_campaign_id cid,count(*) n from p where first_touch_source='campaign' group by 1),
 w as(select * from fn.visitors(s,d)),
 rr as(select r.campaign_id cid,r.person_id pid,r.current_status st,(w.person_id is not null) att from fn.regs(s,d) r join p on p.person_id=r.person_id left join w on w.person_id=r.person_id),
 ra as(select cid,count(distinct pid) reg,count(distinct pid) filter(where st='confirmed') conf,count(distinct pid) filter(where st='cancelled') canc,count(distinct pid) filter(where st='waitlisted') wl,count(distinct pid) filter(where st='interested') intr,count(distinct pid) filter(where st='confirmed' and att) ca from rr group by 1),
 vs as(select w.campaign_id cid,count(*) n from w group by 1)
 select c.campaign_id,c.campaign_name,c.channel,c.owner_name,c.status,c.budget_inr,c.bet,c.benchmark_campaign_id,c.benchmark_showup,
  coalesce(m.spend,0)::bigint,coalesce(m.i,0)::bigint,coalesce(m.c,0)::bigint,coalesce(m.ss,0)::bigint,coalesce(m.st,0)::bigint,coalesce(l.n,0),coalesce(ra.reg,0),coalesce(ra.conf,0),coalesce(ra.canc,0),coalesce(ra.wl,0),coalesce(ra.intr,0),coalesce(vs.n,0),coalesce(ra.ca,0)
 from app.campaigns c left join m on m.cid=c.campaign_id left join l on l.cid=c.campaign_id left join ra on ra.cid=c.campaign_id left join vs on vs.cid=c.campaign_id
 where c.season=s order by c.campaign_id $$;
create function fn.totals(s text,d date) returns table(spend bigint,leads bigint,external_people bigint,registered bigint,confirmed bigint,cancelled bigint,waitlisted bigint,interested bigint,visitors bigint,registered_visitors bigint,walkin_visitors bigint,confirmed_attended bigint,person_days bigint,people_goal int,registration_goal int,visitor_goal int,budget int,target_version text) language sql stable as $$
 with t as(select * from app.targets where season=s and effective_at<fn.cut(d) order by effective_at desc,rid desc limit 1),
 p as(select * from fn.ppl(s,d) where person_type='external'),
 r as(select g.* from fn.regs(s,d) g join p on p.person_id=g.person_id), w as(select * from fn.visitors(s,d))
 select (select coalesce(sum(x.marketing_spend_inr),0)::bigint from fn.dm(s,d) x),(select count(*) from p where first_touch_source='campaign'),(select count(*) from p),
 (select count(distinct r.person_id) from r),(select count(distinct r.person_id) from r where r.current_status='confirmed'),(select count(distinct r.person_id) from r where r.current_status='cancelled'),(select count(distinct r.person_id) from r where r.current_status='waitlisted'),(select count(distinct r.person_id) from r where r.current_status='interested'),
 (select count(*) from w),(select count(*) from w where w.registered),(select count(*) from w where not w.registered),(select count(distinct r.person_id) from r join w on w.person_id=r.person_id where r.current_status='confirmed'),(select coalesce(sum(w.days),0)::bigint from w),
 t.identified_external_people_goal,t.registration_goal,t.unique_external_visitors_goal,t.marketing_budget_inr,t.target_version from (select 1) o left join t on true $$;

-- Copilot views. Scope (season, as-of) comes from transaction-local settings.
create function fn.s() returns text language sql stable as $$ select current_setting('app.season') $$;
create function fn.d() returns date language sql stable as $$ select current_setting('app.as_of')::date $$;
create view v.campaigns as select campaign_id,campaign_name,channel,target_audience,objective,owner_name,planned_start_at,planned_end_at,status,budget_inr,bet,provenance from app.campaigns where season=fn.s();
create view v.targets as select effective_at,identified_external_people_goal,registration_goal,unique_external_visitors_goal,marketing_budget_inr,target_version,provenance from app.targets where season=fn.s() and effective_at<fn.cut(fn.d());
create view v.daily_marketing as select activity_date,campaign_id,campaign_name,impressions,clicks,reported_reach,landing_page_sessions,registration_starts,marketing_spend_inr,platform,provenance from fn.dm(fn.s(),fn.d());
create view v.people as select person_id,person_name,person_type,first_seen_at,first_touch_source,first_campaign_id as campaign_id,first_campaign_name as campaign_name,provenance from fn.ppl(fn.s(),fn.d());
create view v.interactions as select interaction_id,person_id,campaign_id,campaign_name,occurred_at,event_type,detail from fn.inter(fn.s(),fn.d());
create view v.registrations as select x.registration_id,x.person_id,x.campaign_id,x.registered_at,x.current_status,x.status_since,p.person_type from fn.regs(fn.s(),fn.d()) x left join fn.ppl(fn.s(),fn.d()) p on p.person_id=x.person_id;
create view v.registration_history as select history_id,registration_id,person_id,campaign_id,effective_at,status from fn.hist(fn.s(),fn.d());
create view v.checkins as select event_id,person_id,registration_id,campaign_id,occurred_at,result,verification,source from fn.chk(fn.s(),fn.d());
create view v.visitors as select * from fn.visitors(fn.s(),fn.d());
create view v.campaign_metrics as select * from fn.campaign_base(fn.s(),fn.d());
create view v.totals as select * from fn.totals(fn.s(),fn.d());
create view v.tasks as select id,title,campaign_id,owner_name,due_date,status,priority,source,rationale from app.tasks where season=fn.s();
create view v.settings as select * from app.settings where season=fn.s();

do $$ begin if not exists(select 1 from pg_roles where rolname='copilot_ro') then create role copilot_ro nologin; end if; end $$;
do $$ begin execute format('grant copilot_ro to %I', current_user); end $$;
grant usage on schema v,fn to copilot_ro;
grant select on all tables in schema v to copilot_ro;
grant execute on all functions in schema fn to copilot_ro;
alter function fn.dm(text,date) security definer;
alter function fn.ppl(text,date) security definer;
alter function fn.hist(text,date) security definer;
alter function fn.inter(text,date) security definer;
alter function fn.chk(text,date) security definer;
alter function fn.regs(text,date) security definer;
alter function fn.visitors(text,date) security definer;
alter function fn.campaign_base(text,date) security definer;
alter function fn.totals(text,date) security definer;
-- planner: function row counts are invisible to it, so forbid nested loops and give honest estimates
do $$ declare f text; begin
 foreach f in array array['dm','ppl','hist','inter','chk','regs','visitors'] loop
  execute format('alter function fn.%I(text,date) rows 4000', f);
  execute format('alter function fn.%I(text,date) set enable_nestloop=off', f);
 end loop;
 foreach f in array array['campaign_base','totals'] loop execute format('alter function fn.%I(text,date) set enable_nestloop=off', f); end loop;
end $$;
