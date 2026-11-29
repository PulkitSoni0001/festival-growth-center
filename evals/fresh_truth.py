import pandas as pd, json
S = pd.read_excel('data/original/Attendee Dataset.xlsx', sheet_name=None)
P, R = S['People'], S['Registrations']; e = set(P[P.person_type == 'external'].person_id)
C = S['Check-ins'].drop_duplicates('event_id'); M = S['Daily Marketing'].drop_duplicates('activity_id')
H = S['Registration History'].drop_duplicates('history_id').sort_values('effective_at').groupby('registration_id').tail(1).set_index('registration_id').status
v = C[(C.result == 'admitted') & (C.verification == 'verified')]; a = v[v.person_id.isin(e)]
hr = lambda d: d.groupby(pd.to_datetime(d.occurred_at).dt.hour).size()
r = R[R.person_id.isin(e)].copy(); r['st'] = r.registration_id.map(H)
cr = r.groupby('campaign_name').st.apply(lambda s: round(100 * (s == 'cancelled').mean(), 1)).sort_values()
sp = M.groupby('campaign_name').marketing_spend_inr.sum()
m = M[pd.to_datetime(M.activity_date) < '2025-04-01']
d = a.assign(d=pd.to_datetime(a.occurred_at).dt.date.astype(str)).groupby('d').person_id.nunique().to_dict()
n = ((r.registered_at < '2025-04-01') & (r.campaign_id == 'C05')).sum()
spn = m[m.campaign_id == 'C05'].marketing_spend_inr.sum()
out = dict(hour=f"hour 11; all verified {hr(v).max()}, external only {hr(a).max()}", share=f"{100 * (sp['Paid Social'] + sp['Creator Partners']) / sp.sum():.1f}%",
           cancel=f"{cr.index[-1]} {cr.iloc[-1]}% of registrants (next {cr.index[-2]} {cr.iloc[-2]}%)", march=f"Referrals {spn}/{n} = {spn / n:.1f}", days=str(d))
json.dump(out, open('evals/fresh_truth.json', 'w')); print(out)
