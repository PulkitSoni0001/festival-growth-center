-- Ready-made facts so the copilot does not re-derive joins. Safe to re-run.
drop view if exists v.campaign_metrics, v.totals, v.person_facts, v.checkins, v.visitors_by_day;
create view v.campaign_metrics as select x.*,
 (x.confirmed-x.confirmed_attended) as confirmed_no_shows,
 round(100.0*x.confirmed_attended/nullif(x.confirmed,0),1) as showup_pct_of_confirmed,
 round(100.0*x.registered/nullif(x.leads,0),1) as lead_to_reg_pct,
 round(1.0*x.spend/nullif(x.visitors,0),1) as spend_per_visitor,
 round(1.0*x.spend/nullif(x.registered,0),1) as spend_per_registration
 from fn.campaign_base(fn.s(),fn.d()) x;
create view v.totals as select x.*,
 (x.confirmed-x.confirmed_attended) as confirmed_no_shows,
 round(100.0*x.confirmed_attended/nullif(x.confirmed,0),1) as showup_pct_of_confirmed,
 round(1.0*x.spend/nullif(x.visitors,0),1) as spend_per_visitor
 from fn.totals(fn.s(),fn.d()) x;
create view v.person_facts as
 with p as(select * from fn.ppl(fn.s(),fn.d()) where person_type='external'),
 i as(select person_id,bool_or(event_type='brochure_download') b,bool_or(event_type='registration_start') rs,bool_or(event_type='event_question_submitted') eq,bool_or(event_type='nurture_email_sent') ns,bool_or(event_type='nurture_email_opened') nop,bool_or(event_type='nurture_email_clicked') nc,bool_or(event_type='opted_out') oo from fn.inter(fn.s(),fn.d()) group by 1),
 r as(select person_id,max(registration_id) rgid,max(current_status) st,min(registered_at) ra from fn.regs(fn.s(),fn.d()) group by 1),
 w as(select * from fn.visitors(fn.s(),fn.d()))
 select p.person_id,p.person_name,p.first_campaign_id as campaign_id,p.first_campaign_name as campaign_name,p.first_touch_source,p.first_seen_at,
 r.rgid as registration_id,(r.person_id is not null) as registered,r.ra as registered_at,r.st as current_status,(w.person_id is not null) as attended,coalesce(w.days,0) as days_attended,
 coalesce(i.b,false) as downloaded_brochure,coalesce(i.rs,false) as started_form,coalesce(i.eq,false) as asked_question,coalesce(i.ns,false) as got_nurture_email,coalesce(i.nop,false) as opened_nurture_email,coalesce(i.nc,false) as clicked_nurture_email,coalesce(i.oo,false) as opted_out
 from p left join i on i.person_id=p.person_id left join r on r.person_id=p.person_id left join w on w.person_id=p.person_id;
create view v.checkins as select x.event_id,x.person_id,p.person_type,x.registration_id,x.campaign_id,x.occurred_at,x.result,x.verification,x.source,(coalesce(p.person_type,'')='external' and x.result='admitted' and x.verification='verified') as counts_as_visit from fn.chk(fn.s(),fn.d()) x left join fn.ppl(fn.s(),fn.d()) p on p.person_id=x.person_id;
create view v.visitors_by_day as select occurred_at::date as visit_date,count(distinct person_id) as unique_visitors from v.checkins where counts_as_visit group by 1;
grant select on all tables in schema v to copilot_ro;
