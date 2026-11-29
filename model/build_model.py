"""Bottom-up visitor model. Prints the results, writes model.xlsx (live formulas) and model.json."""
import json, math
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill
# name, 2025 spend, 2025 visitors, 2027 budget, 2025 confirmed show-up (DATASET)
CH=[("College Block Passes",31000,385,260000,385/420),("Squad Unlock Referrals",19000,275,170000,275/320),
("Campus Ambassadors",42000,390,190000,390/480),("Community Groups",16000,165,70000,165/185),
("Organic Search",14000,195,50000,195/225),("Creators Pay-per-Check-in",59000,175,50000,175/290),("Paid Retargeting",93000,340,50000,340/580)]
POP=160000; COMMIT=40000; RESERVE=160000
SC={"base":dict(beta=.70,pop_cpv=216,overlap=.10,recover=.10),"stretch":dict(beta=.85,pop_cpv=135,overlap=.05,recover=.25)}
WALK=125/1925
out={}
for k,s in SC.items():
    rows=[(n,v0*(b/s0)**s["beta"],sh) for n,s0,v0,b,sh in CH]; rows.append(("Campus Pop-ups",POP/s["pop_cpv"],390/480))
    gross=sum(r[1] for r in rows); net=gross*(1-s["overlap"])
    noshow=sum(r[1]*(1-s["overlap"])/r[2]*(1-r[2]) for r in rows); commit=noshow*s["recover"]
    reg_att=net+commit; walk=reg_att*WALK; total=reg_att+walk
    show=net/(net+noshow)
    out[k]=dict(**s,channels={n:round(v) for n,v,_ in rows},gross=round(gross),overlap_lost=round(gross-net),noshow=round(noshow),commitment=round(commit),walkins=round(walk),total=round(total),cpv=round(1200000/total),person_days=round(total*2775/2050),showup_pre=round(show,3),
      confirmed=round(net+noshow))
out["sensitivity_total_by_beta"]={}
for b in (.6,.7,.8,.85,.9,1.0):
    for k in ("base",):
        s=SC[k]; g=sum(v0*(x/s0)**b for _,s0,v0,x,_ in CH)+POP/s["pop_cpv"]; n=g*.9
        out["sensitivity_total_by_beta"][b]=round((n+out[k]["commitment"])*(1+WALK))
out["capacity"]=dict(per_day_assumed=10000,days=2,person_days_per_visitor=round(2775/2050,3),max_unique=int(20000/(2775/2050)),plan_85pct=int(.85*20000/(2775/2050)))
json.dump(out,open("model/model.json","w"),indent=1)
print(json.dumps(out,indent=1))
wb=Workbook(); w=wb.active; w.title="Model"; B=Font(bold=True); Y=PatternFill("solid",fgColor="FFF2CC")
w.append(["Input","Base","Stretch","Source type"])
for r in [["Diminishing-returns exponent β",.7,.85,"ASSUMPTION"],["Pop-up ₹/visitor",216,135,"ASSUMPTION (2x / 1.25x 2025 ambassador ₹108)"],["Cross-channel overlap",.1,.05,"ASSUMPTION"],["No-shows recovered by commitment engine",.1,.25,"ASSUMPTION"],["Walk-ins per registered visitor","=125/1925","=125/1925","DATASET"],["Person-days per visitor","=2775/2050","=2775/2050","DATASET (1,430 + 1,345 daily uniques / 2,050)"],["Safe capacity per day",10000,10000,"ASSUMPTION (venue not chosen)"]]: w.append(r)
w.append([]); w.append(["Channel","2025 spend (DATASET)","2025 visitors (DATASET)","2027 budget (ASSUMPTION)","2025 show-up (DATASET)","Base visitors","Stretch visitors","Base no-shows net","Stretch no-shows net"])
h=w.max_row
for n,s0,v0,b,sh in CH:
    r=w.max_row+1; w.append([n,s0,v0,b,sh,f"=C{r}*(D{r}/B{r})^$B$2",f"=C{r}*(D{r}/B{r})^$C$2",f"=F{r}*(1-$B$4)/E{r}*(1-E{r})",f"=G{r}*(1-$C$4)/E{r}*(1-E{r})"])
r=w.max_row+1; w.append(["Campus Pop-ups (proxy: ambassadors)",None,None,POP,390/480,f"=D{r}/$B$3",f"=D{r}/$C$3",f"=F{r}*(1-$B$4)/E{r}*(1-E{r})",f"=G{r}*(1-$C$4)/E{r}*(1-E{r})"])
w.append(["Commitment engine (no acquisition)",None,None,COMMIT]); w.append(["Reserve",None,None,RESERVE]); e=w.max_row
w.append(["Total budget",None,None,f"=SUM(D{h+1}:D{e})"])
def add(l,f,g): w.append([l,None,None,None,None,f,g]); return w.max_row
a=add("Gross visitors",f"=SUM(F{h+1}:F{r})",f"=SUM(G{h+1}:G{r})"); b_=add("Net of overlap",f"=F{a}*(1-B4)",f"=G{a}*(1-C4)")
c=add("Commitment recovery",f"=SUM(H{h+1}:H{r})*B5",f"=SUM(I{h+1}:I{r})*C5"); d=add("Walk-ins",f"=(F{b_}+F{c})*B6",f"=(G{b_}+G{c})*C6")
t=add("TOTAL UNIQUE VISITORS",f"=F{b_}+F{c}+F{d}",f"=G{b_}+G{c}+G{d}"); add("₹ per visitor",f"=D{e+1}/F{t}",f"=D{e+1}/G{t}")
add("Person-days needed",f"=F{t}*B7",f"=G{t}*C7"); add("Capacity (2 days)","=2*B8","=2*C8")
for row in (1,h,t): 
    for x in w[row]: x.font=B
for row in (2,3,4,5,8):
    for col in "BC": w[f"{col}{row}"].fill=Y
for col,wd in zip("ABCDEFGHI",(40,20,20,20,18,16,16,18,18)): w.column_dimensions[col].width=wd
wb.save("model/model.xlsx")
