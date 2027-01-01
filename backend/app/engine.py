import json, math, os, logging
from datetime import datetime, date, time, timedelta, timezone
from zoneinfo import ZoneInfo
from .db import db, POSTGRES
log=logging.getLogger(__name__)
def now(): return datetime.now(timezone.utc)
def iso(t): return t.astimezone(timezone.utc).isoformat(timespec="seconds")
def dt(s): return datetime.fromisoformat(s)
def notify(d,uid,kind,message,key,t):
    d.execute("INSERT INTO notifications(user_id,kind,message,event_key,created_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id,event_key) DO NOTHING",(uid,kind,message,key,iso(t)))
def caregivers(d,pid):
    return [r["caregiver_id"] for r in d.all("SELECT a.caregiver_id FROM assignments a JOIN users u ON a.caregiver_id=u.id WHERE a.patient_id=? AND u.active=1",(pid,))]
def alert(d,pid,kind,message,key,t):
    notify(d,pid,kind,message,key,t)
    for cid in caregivers(d,pid): notify(d,cid,kind,message,key,t)
def refill_estimates(d,pid,t):
    medicines=d.all("SELECT * FROM medicines WHERE patient_id=? AND active=1",(pid,))
    user=d.one("SELECT timezone FROM users WHERE id=?",(pid,))
    today=t.astimezone(ZoneInfo(user["timezone"])).date()
    result=[]
    for m in medicines:
        if today < date.fromisoformat(m["start_date"]) or (m["end_date"] and today>date.fromisoformat(m["end_date"])): continue
        schedules=d.all("SELECT * FROM schedules WHERE medicine_id=? AND active=1",(m["id"],))
        active=[s for s in schedules if date.fromisoformat(s["start_date"])<=today and (not s["end_date"] or date.fromisoformat(s["end_date"])>=today)]
        planned=sum(s["quantity"]*len(json.loads(s["times"]))*len(json.loads(s["days"]))/7 for s in active)
        history=d.one("SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status='taken' THEN 1 ELSE 0 END),0) AS taken FROM doses WHERE medicine_id=? AND due_at>=? AND due_at<=? AND status IN ('taken','missed')",(m["id"],iso(t-timedelta(days=14)),iso(t)))
        adherence=history["taken"]/history["n"] if history["n"] else None
        # Conservative planning estimate uses prescribed schedule. Past adherence is displayed separately.
        remaining=math.floor(m["stock"]/planned) if planned else None
        depletion=today+timedelta(days=min(remaining,36500)) if remaining is not None and remaining<=36500 else None
        result.append({"medicine_id":m["id"],"name":m["name"],"stock":m["stock"],"planned_daily_units":round(planned,2),"days_left":remaining,"depletion_date":depletion.isoformat() if depletion else None,"refill_date":max(today,depletion-timedelta(days=5)).isoformat() if depletion else None,"recent_adherence":round(adherence*100) if adherence is not None else None,"low_stock":remaining is not None and remaining<=5})
    return result
def tick(t=None):
    t=t or now()
    with db() as d:
        schedules=d.all("""SELECT s.*,m.patient_id,m.name,m.start_date AS mstart,m.end_date AS mend,u.timezone
        FROM schedules s JOIN medicines m ON m.id=s.medicine_id JOIN users u ON u.id=m.patient_id
        WHERE s.active=1 AND m.active=1 AND u.active=1""")
        for s in schedules:
            zone=ZoneInfo(s["timezone"]); today=t.astimezone(zone).date()
            start=max(date.fromisoformat(s["start_date"]),date.fromisoformat(s["mstart"]),dt(s["created_at"]).astimezone(zone).date(),today-timedelta(days=30))
            end=min(today, date.fromisoformat(s["end_date"]) if s["end_date"] else today,date.fromisoformat(s["mend"]) if s["mend"] else today)
            for i in range(max(0,(end-start).days+1)):
                day=start+timedelta(days=i)
                if day.weekday() not in json.loads(s["days"]): continue
                for tm in json.loads(s["times"]):
                    due=datetime.combine(day,time.fromisoformat(tm),zone)
                    if due<dt(s["created_at"]): continue
                    d.execute("""INSERT INTO doses(patient_id,schedule_id,medicine_id,medicine_name,quantity,due_at)
                    VALUES(?,?,?,?,?,?) ON CONFLICT(schedule_id,due_at) DO NOTHING""",(s["patient_id"],s["id"],s["medicine_id"],s["name"],s["quantity"],iso(due)))
        for dose in d.all("SELECT * FROM doses WHERE status IN ('pending','snoozed') AND due_at<=?"+(" FOR UPDATE" if POSTGRES else ""),(iso(t),)):
            effective=dt(dose["snooze_until"] or dose["due_at"])
            if effective>t: continue
            if t-effective>=timedelta(minutes=int(os.getenv("MISSED_AFTER_MINUTES","120"))):
                changed=d.execute("UPDATE doses SET status='missed',acted_at=? WHERE id=? AND status IN ('pending','snoozed')",(iso(t),dose["id"])).rowcount
                if changed: alert(d,dose["patient_id"],"missed",f"Missed dose recorded: {dose['medicine_name']}",f"missed:{dose['id']}",t)
            else:
                notify(d,dose["patient_id"],"reminder",f"Scheduled medicine: {dose['medicine_name']}",f"dose:{dose['id']}:{iso(effective)}",t)
        for u in d.all("SELECT id,timezone FROM users WHERE role='patient' AND active=1"):
            day=t.astimezone(ZoneInfo(u["timezone"])).date().isoformat()
            for r in refill_estimates(d,u["id"],t):
                if r["low_stock"]: alert(d,u["id"],"refill",f"Check stock of {r['name']} — estimated {r['days_left']} days left.",f"refill:{r['medicine_id']}:{day}",t)
            for p in d.all("SELECT * FROM prescriptions WHERE patient_id=? AND expires_on IS NOT NULL",(u["id"],)):
                if 0 <= (date.fromisoformat(p["expires_on"])-date.fromisoformat(day)).days<=7:
                    alert(d,u["id"],"prescription",f"Review expiry date for {p['label']}.",f"rx:{p['id']}:{day}",t)
