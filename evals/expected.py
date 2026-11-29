"""Independent pandas ground truth, straight from the original xlsx (no shared code with the SQL layer)."""
import pandas as pd, json
S = pd.read_excel('data/original/Attendee Dataset.xlsx', sheet_name=None)
P, R = S['People'], S['Registrations']
H = S['Registration History'].drop_duplicates('history_id')
C = S['Check-ins'].drop_duplicates('event_id')
M = S['Daily Marketing'].drop_duplicates('activity_id')
out = {}
for d in ['2025-02-15', '2025-03-14', '2025-03-31', '2025-04-11', '2025-04-12', '2025-04-20']:
    c = pd.Timestamp(d) + pd.Timedelta(days=1)
    p = P[(P.person_type == 'external') & (P.first_seen_at < c)]
    e = set(p.person_id)
    r = R[(R.registered_at < c) & R.person_id.isin(e)]
    h = H[H.effective_at < c].sort_values('effective_at').groupby('registration_id').tail(1).set_index('registration_id').status
    st = r.registration_id.map(h)
    a = C[(C.occurred_at < c) & (C.result == 'admitted') & (C.verification == 'verified') & C.person_id.isin(e)]
    m = M[pd.to_datetime(M.activity_date) < c]
    camp = {}
    for cid, n in zip(S['Campaigns'].campaign_id, S['Campaigns'].campaign_name):
        pc = set(p[p.first_campaign_id == cid].person_id)
        camp[cid] = dict(spend=int(m[m.campaign_id == cid].marketing_spend_inr.sum()), leads=len(pc),
                         registered=int((r.campaign_id == cid).sum()), confirmed=int(((r.campaign_id == cid) & (st == 'confirmed')).sum()),
                         visitors=len(set(a.person_id) & pc))
    out[d] = dict(spend=int(m.marketing_spend_inr.sum()), leads=int((p.first_touch_source == 'campaign').sum()), external_people=len(p),
                  registered=int(r.person_id.nunique()), confirmed=int((st == 'confirmed').sum()), cancelled=int((st == 'cancelled').sum()),
                  waitlisted=int((st == 'waitlisted').sum()), visitors=int(a.person_id.nunique()), campaigns=camp)
json.dump(out, open('evals/expected.json', 'w'), indent=1)
print({k: (v['registered'], v['confirmed'], v['visitors'], v['spend']) for k, v in out.items()})
