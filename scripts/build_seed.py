"""Original xlsx -> data/seed/*.json (every row, duplicates kept) + a clearly tagged SIMULATED 2027 season."""
import pandas as pd, json, random, os
from datetime import date, timedelta
random.seed(7)
S = pd.read_excel('data/original/Attendee Dataset.xlsx', sheet_name=None)
os.makedirs('data/seed', exist_ok=True)
names = {'Targets': 'targets', 'Campaigns': 'campaigns', 'Daily Marketing': 'daily_marketing', 'People': 'people',
         'Interest and Engagement': 'interactions', 'Registrations': 'registrations',
         'Registration History': 'registration_history', 'Check-ins': 'checkins'}
T = {}

def clean(v):
    if pd.isna(v):
        return None
    if hasattr(v, 'isoformat'):
        return str(pd.Timestamp(v))
    return v.item() if hasattr(v, 'item') else v

for s, t in names.items():
    T[t] = [{**{k: clean(v) for k, v in r.items()}, 'season': '2025', 'provenance': 'original'} for r in S[s].to_dict('records')]
for r in T['campaigns']:
    r.update(status='ended', budget_inr=None, benchmark_campaign_id=None, benchmark_showup=None, bet=None)

# ---------- simulated 2027 season, snapshot 10 Jan 2027 ----------
START, ASOF = date(2026, 12, 1), date(2027, 1, 10)
# id,name,channel,audience,objective,owner,benchmark campaign,benchmark show-up,bet,budget,leads,reg rate,confirm rate,spend,trend
C = [
 ('N01', 'College Block Passes', 'college_partners', 'Clubs and departments at target colleges', 'Committed group headcount, released if unfilled', 'Meera Iyer', 'C04', None, 1, 260000, 900, .90, .93, 118000, 1.3),
 ('N02', 'Squad Unlock Referrals', 'referrals', 'Friends of registered students', 'Squads unlock perks only after check-in', 'Dev Malhotra', 'C05', None, 2, 170000, 610, .66, .90, 66000, 1.0),
 ('N03', 'Campus Ambassadors', 'ambassadors', 'Students reached by peer reps', 'Peer registrations, paid on verified check-in', 'Meera Iyer', 'C01', None, None, 190000, 640, .85, .91, 98000, 1.0),
 ('N04', 'Campus Pop-ups', 'popups', 'Students met on campus', 'QR registration on the spot', 'Nisha Rao', None, .72, 3, 160000, 260, .78, .85, 58000, 1.1),
 ('N05', 'Community Groups', 'community', 'Student interest communities', 'Nurture community interest', 'Nisha Rao', 'C07', None, None, 70000, 250, .80, .92, 27000, 1.0),
 ('N06', 'Organic Search', 'organic', 'People searching for the fest', 'Capture high-intent demand', 'Arjun Verma', 'C06', None, None, 50000, 230, .86, .90, 20000, 1.0),
 ('N07', 'Creators Pay-per-Check-in', 'creators', 'Followers of student creators', 'Creators paid on verified check-ins', 'Nisha Rao', 'C03', None, 5, 50000, 240, .60, .80, 36000, .8),
 ('N08', 'Paid Retargeting', 'paid_social', 'Identified people who have not registered', 'Capped test only', 'Arjun Verma', 'C02', None, None, 50000, 260, .62, .78, 38000, .6),
 ('N09', 'Commitment Engine', 'commitment', 'All confirmed registrants', 'Slot confirm, refundable deposit, waitlist recycle', 'Dev Malhotra', None, None, 4, 40000, 0, 0, 0, 8000, 1.0)]
owner = {'Meera Iyer': 'T03', 'Arjun Verma': 'T04', 'Nisha Rao': 'T05', 'Dev Malhotra': 'T06'}
fn = "Aarav Aditi Ananya Arnav Bhavna Dhruv Divya Harini Ishaan Kavya Kiran Manav Mihir Neha Nikhil Pallavi Pranav Rhea Riya Rohan Sakshi Sara Tanvi Varun Yash Zoya".split()
ln = "Bhat Chandra Das Desai Garg Gowda Hegde Iyer Jain Joshi Kapoor Kulkarni Mehta Menon Mishra Nair Patel Rao Reddy Saxena Sharma Shetty Verma Vyas".split()
sim = dict(season='2027', provenance='simulated')
T['targets'].append(dict(effective_at='2026-12-01 09:00:00', identified_external_people_goal=9250, registration_goal=7400, unique_external_visitors_goal=6000, marketing_budget_inr=1200000, target_version='2027 base plan', **sim))
days = [START + timedelta(i) for i in range((ASOF - START).days + 1)]
pid = rid = hid = iid = 0
for (c, n, ch, aud, obj, o, bc, bs, bet, bud, leads, rr, cr, sp, tr) in C:
    T['campaigns'].append(dict(campaign_name=n, channel=ch, target_audience=aud, objective=obj, owner_name=o, created_at='2026-11-28 09:00:00', planned_start_at='2026-12-01 09:00:00', planned_end_at='2027-02-14 20:00:00', campaign_id=c, owner_id=owner[o], status='active', budget_inr=bud, benchmark_campaign_id=bc, benchmark_showup=bs, bet=bet, **sim))
    w = [(1 + (tr - 1) * i / len(days)) * random.uniform(.6, 1.4) for i in range(len(days))]
    tot = sum(w)
    spend = [round(sp * x / tot) for x in w]
    spend[-1] += sp - sum(spend)
    who = random.choices(range(len(days)), weights=w, k=leads)
    by = [0] * len(days)
    for x in who:
        by[x] += 1
    for i, d in enumerate(days):
        ss = by[i] * random.randint(5, 8) + random.randint(1, 6) if leads else 0
        T['daily_marketing'].append(dict(campaign_name=n, owner_name=o, activity_date=d.isoformat(), impressions=ss * random.randint(30, 55), clicks=round(ss * 1.3), reported_reach=ss * random.randint(20, 30), landing_page_sessions=ss, registration_starts=round(by[i] * 1.3), marketing_spend_inr=spend[i], platform='simulated', activity_id=f'SIM-{c}-{d:%Y%m%d}', campaign_id=c, owner_id=owner[o], **sim))
    for x in who:
        pid += 1
        p, d, nm = f'S{pid:05d}', days[x], f'{random.choice(fn)} {random.choice(ln)}'
        cm = dict(person_name=nm, campaign_name=n, owner_name=o, person_id=p, campaign_id=c, owner_id=owner[o])
        T['people'].append(dict(person_name=nm, person_type='external', first_seen_at=f'{d} 09:00:00', first_touch_source='campaign', first_campaign_name=n, owner_name=o, person_id=p, first_campaign_id=c, owner_id=owner[o], **sim))
        iid += 1
        T['interactions'].append(dict(**cm, occurred_at=f'{d} 09:00:00', event_type='page_visit', detail='Simulated page visit.', interaction_id=f'SI{iid:06d}', **sim))
        if random.random() < rr:
            rd = d + timedelta(random.choice([0, 0, 1, 2, 4]))
            if rd <= ASOF:
                rid += 1
                r = f'SR{rid:05d}'
                T['registrations'].append(dict(**cm, registered_at=f'{rd} 10:00:00', registration_id=r, **sim))
                hid += 1
                T['registration_history'].append(dict(**cm, effective_at=f'{rd} 10:00:00', status='interested', history_id=f'SH{hid:06d}', registration_id=r, **sim))
                hd = rd + timedelta(random.choice([1, 2]))
                if hd <= ASOF:
                    st = 'confirmed' if random.random() < cr else random.choice(['waitlisted', 'cancelled'])
                    hid += 1
                    T['registration_history'].append(dict(**cm, effective_at=f'{hd} 12:00:00', status=st, history_id=f'SH{hid:06d}', registration_id=r, **sim))
tk = [('Sign 30 more colleges for block passes', 'N01', 'Meera Iyer', '2027-01-20', 'in_progress', 'high'),
      ('Set rule: release unfilled block seats 5 days out', 'N01', 'Meera Iyer', '2027-02-06', 'todo', 'medium'),
      ('A/B test: squad of 3 vs squad of 5 unlock', 'N02', 'Dev Malhotra', '2027-01-17', 'todo', 'high'),
      ('Freeze creator spend until check-in terms are signed', 'N07', 'Nisha Rao', '2027-01-08', 'in_progress', 'high'),
      ('Audit retargeting audience quality', 'N08', 'Arjun Verma', '2027-01-09', 'todo', 'medium'),
      ('Run 10 pop-up pilot days', 'N04', 'Nisha Rao', '2027-01-18', 'in_progress', 'medium'),
      ('Launch slot-confirm deposit pilot', 'N09', 'Dev Malhotra', '2027-01-22', 'todo', 'high'),
      ('File event permission application', 'N01', 'Meera Iyer', '2027-01-30', 'todo', 'high')]
T['tasks'] = [dict(season='2027', title=t, campaign_id=c, owner_name=o, due_date=d, status=s, priority=p, source='seed') for t, c, o, d, s, p in tk]
for k, v in T.items():
    with open(f'data/seed/{k}.json', 'w', encoding='utf-8') as f:
        json.dump(v, f, separators=(',', ':'))
    print(k, len(v))
