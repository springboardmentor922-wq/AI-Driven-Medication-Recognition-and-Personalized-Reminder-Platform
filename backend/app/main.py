import asyncio, json, logging, os
from contextlib import asynccontextmanager, suppress
from datetime import timedelta
from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.responses import StreamingResponse
import csv, io
from . import schemas as S
from .config import ORIGINS
from .db import db, init, POSTGRES
from .security import current_user, hash_password, verify, token, public, require, patient_access
from .engine import now, iso, dt, tick, alert, refill_estimates
from .delivery import dispatch
from .ocr import extract
log=logging.getLogger(__name__)
def fail(message="Not found",code=404): raise HTTPException(code,message)
def seed_admin():
    email=os.getenv("ADMIN_EMAIL","").strip().lower(); password=os.getenv("ADMIN_PASSWORD","")
    if not email or not password: return
    if len(password)<12: raise RuntimeError("ADMIN_PASSWORD requires 12 characters")
    with db() as d:
        d.execute("INSERT INTO users(name,email,password,role,created_at) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING",("Administrator",email,hash_password(password),"admin",iso(now())))
async def loop():
    while True:
        try:
            await asyncio.to_thread(tick)
            await asyncio.to_thread(dispatch)
        except Exception: log.exception("Scheduler iteration failed")
        await asyncio.sleep(30)
@asynccontextmanager
async def life(app):
    init(); seed_admin()
    task=asyncio.create_task(loop()) if os.getenv("SCHEDULER_ENABLED","1")=="1" else None
    yield
    if task:
        task.cancel()
        with suppress(asyncio.CancelledError): await task
app=FastAPI(title="PillSync API",version="1.0.0",lifespan=life)
app.add_middleware(CORSMiddleware,allow_origins=ORIGINS,allow_methods=["GET","POST","PUT","DELETE","PATCH"],allow_headers=["Authorization","Content-Type"])
from .extras import router
app.include_router(router)
U=Depends(current_user)
@app.get("/api/health")
def health(): return {"status":"ok"}
@app.post("/api/auth/register",status_code=201)
def register(p:S.Register):
    with db() as d:
        row=d.one("INSERT INTO users(name,email,password,role,created_at) VALUES(?,?,?,?,?) ON CONFLICT(email) DO NOTHING RETURNING id",(p.name,p.email,hash_password(p.password),p.role,iso(now())))
        if not row: fail("Email already registered",409)
    return {"access_token":token(row["id"]),"token_type":"bearer"}
def authenticate(email,password):
    with db() as d: u=d.one("SELECT * FROM users WHERE email=? AND active=1",(email.strip().lower(),))
    if not u or not verify(password,u["password"]): fail("Invalid credentials",401)
    return {"access_token":token(u["id"]),"token_type":"bearer"}
@app.post("/api/auth/login")
def login(p:S.Login): return authenticate(p.email,p.password)
@app.post("/api/auth/token")
def swagger_login(form:OAuth2PasswordRequestForm=Depends()): return authenticate(form.username,form.password)
@app.get("/api/me")
def me(u=U): return public(u)
@app.put("/api/me")
def profile(p:S.Profile,u=U):
    with db() as d:
        d.execute("UPDATE users SET name=?,phone=?,dob=?,conditions=?,timezone=? WHERE id=?",(p.name,p.phone,str(p.dob) if p.dob else None,p.conditions,p.timezone,u["id"]))
        return public(d.one("SELECT * FROM users WHERE id=?",(u["id"],)))
@app.get("/api/patients")
def patients(u=U):
    require(u,"caregiver")
    with db() as d: return [public(x) for x in d.all("SELECT u.* FROM users u JOIN assignments a ON u.id=a.patient_id WHERE a.caregiver_id=? AND u.active=1 ORDER BY u.name",(u["id"],))]
@app.get("/api/admin/users")
def users(u=U):
    require(u,"admin")
    with db() as d: return [public(x) for x in d.all("SELECT * FROM users ORDER BY id")]
@app.patch("/api/admin/users/{uid}")
def active(uid:int,p:S.Active,u=U):
    require(u,"admin")
    if uid==u["id"]: fail("Cannot deactivate your own account",400)
    with db() as d:
        if not d.execute("UPDATE users SET active=? WHERE id=?",(int(p.active),uid)).rowcount: fail()
        if not p.active:
            d.execute("DELETE FROM devices WHERE user_id=?",(uid,))
            d.execute("UPDATE doses SET status='cancelled' WHERE patient_id=? AND status IN ('pending','snoozed')",(uid,))
    return {"ok":True}
@app.get("/api/admin/assignments")
def assignments(u=U):
    require(u,"admin")
    with db() as d: return d.all("SELECT a.*,c.name AS caregiver_name,p.name AS patient_name FROM assignments a JOIN users c ON c.id=a.caregiver_id JOIN users p ON p.id=a.patient_id")
@app.post("/api/admin/assignments")
def assign(p:S.Assignment,u=U):
    require(u,"admin")
    with db() as d:
        for uid,role in [(p.caregiver_id,"caregiver"),(p.patient_id,"patient")]:
            if not d.one("SELECT id FROM users WHERE id=? AND role=? AND active=1",(uid,role)): fail(f"Invalid {role}",400)
        d.execute("INSERT INTO assignments VALUES(?,?) ON CONFLICT DO NOTHING",(p.caregiver_id,p.patient_id))
    return {"ok":True}
@app.delete("/api/admin/assignments/{cid}/{pid}")
def unassign(cid:int,pid:int,u=U):
    require(u,"admin")
    with db() as d: d.execute("DELETE FROM assignments WHERE caregiver_id=? AND patient_id=?",(cid,pid))
    return {"ok":True}
@app.get("/api/admin/summary")
def admin_summary(u=U):
    require(u,"admin")
    with db() as d:
        return {"users":d.all("SELECT role,COUNT(*) AS count FROM users GROUP BY role"),"medicines":d.one("SELECT COUNT(*) AS n FROM medicines")["n"],"doses":d.all("SELECT status,COUNT(*) AS count FROM doses GROUP BY status")}
def med_values(p):
    return (p.name,p.kind,p.strength,p.stock,p.condition,p.instructions,str(p.start_date),str(p.end_date) if p.end_date else None,int(p.active))
@app.get("/api/medicines")
def medicines(patient_id:int|None=None,u=U):
    with db() as d:
        pid=patient_access(d,u,patient_id)
        return d.all("SELECT * FROM medicines WHERE patient_id=? ORDER BY active DESC,name",(pid,))
@app.post("/api/medicines",status_code=201)
def add_med(p:S.Medicine,u=U):
    require(u,"patient")
    with db() as d:
        mid=d.insert("INSERT INTO medicines(name,kind,strength,stock,condition,instructions,start_date,end_date,active,patient_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",med_values(p)+(u["id"],iso(now())))
        return d.one("SELECT * FROM medicines WHERE id=?",(mid,))
@app.get("/api/medicines/{mid}")
def get_med(mid:int,patient_id:int|None=None,u=U):
    with db() as d:
        pid=patient_access(d,u,patient_id)
        return d.one("SELECT * FROM medicines WHERE id=? AND patient_id=?",(mid,pid)) or fail()
@app.put("/api/medicines/{mid}")
def edit_med(mid:int,p:S.Medicine,u=U):
    require(u,"patient")
    with db() as d:
        if not d.execute("UPDATE medicines SET name=?,kind=?,strength=?,stock=?,condition=?,instructions=?,start_date=?,end_date=?,active=? WHERE id=? AND patient_id=?",med_values(p)+(mid,u["id"])).rowcount: fail()
        if not p.active: d.execute("UPDATE doses SET status='cancelled' WHERE medicine_id=? AND status IN ('pending','snoozed')",(mid,))
        return d.one("SELECT * FROM medicines WHERE id=?",(mid,))
@app.delete("/api/medicines/{mid}")
def archive_med(mid:int,u=U):
    require(u,"patient")
    with db() as d:
        if not d.execute("UPDATE medicines SET active=0 WHERE id=? AND patient_id=?",(mid,u["id"])).rowcount: fail()
        d.execute("UPDATE doses SET status='cancelled' WHERE medicine_id=? AND status IN ('pending','snoozed')",(mid,))
    return {"ok":True}
def schedule_dict(r):
    return {**r,"times":json.loads(r["times"]),"days":json.loads(r["days"])}
def create_schedule(d,p,uid):
    m=d.one("SELECT * FROM medicines WHERE id=? AND patient_id=? AND active=1"+(" FOR UPDATE" if POSTGRES else ""),(p.medicine_id,uid))
    if not m: fail("Active medicine not found")
    if str(p.start_date)<m["start_date"] or (m["end_date"] and (not p.end_date or str(p.end_date)>m["end_date"])): fail("Schedule must fit medicine dates",400)
    if p.active:
        new_times={x.strftime("%H:%M") for x in p.times}
        for existing in d.all("SELECT * FROM schedules WHERE medicine_id=? AND active=1",(p.medicine_id,)):
            if existing["end_date"] and existing["end_date"]<str(p.start_date): continue
            if p.end_date and str(p.end_date)<existing["start_date"]: continue
            if set(json.loads(existing["days"])) & set(p.days) and set(json.loads(existing["times"])) & new_times:
                fail("An active schedule already covers one of these days and times",409)
    return d.insert("INSERT INTO schedules(medicine_id,quantity,times,days,start_date,end_date,active,created_at) VALUES(?,?,?,?,?,?,?,?)",(p.medicine_id,p.quantity,json.dumps([x.strftime("%H:%M") for x in p.times]),json.dumps(p.days),str(p.start_date),str(p.end_date) if p.end_date else None,int(p.active),iso(now())))
@app.get("/api/schedules")
def schedules(patient_id:int|None=None,u=U):
    with db() as d:
        pid=patient_access(d,u,patient_id)
        return [schedule_dict(x) for x in d.all("SELECT s.*,m.name FROM schedules s JOIN medicines m ON m.id=s.medicine_id WHERE m.patient_id=? ORDER BY s.active DESC,s.id DESC",(pid,))]
@app.post("/api/schedules",status_code=201)
def add_schedule(p:S.Schedule,u=U):
    require(u,"patient")
    with db() as d: sid=create_schedule(d,p,u["id"])
    tick()
    with db() as d: return schedule_dict(d.one("SELECT * FROM schedules WHERE id=?",(sid,)))
def stop_schedule(d,sid,uid):
    if not d.execute("UPDATE schedules SET active=0 WHERE id=? AND medicine_id IN (SELECT id FROM medicines WHERE patient_id=?)",(sid,uid)).rowcount: fail()
    d.execute("UPDATE doses SET status='cancelled' WHERE schedule_id=? AND status IN ('pending','snoozed')",(sid,))
@app.put("/api/schedules/{sid}")
def update_schedule(sid:int,p:S.Schedule,u=U):
    require(u,"patient")
    with db() as d:
        stop_schedule(d,sid,u["id"])
        replacement=create_schedule(d,p,u["id"])
    tick()
    with db() as d: return schedule_dict(d.one("SELECT * FROM schedules WHERE id=?",(replacement,)))
@app.delete("/api/schedules/{sid}")
def remove_schedule(sid:int,u=U):
    require(u,"patient")
    with db() as d: stop_schedule(d,sid,u["id"])
    return {"ok":True}
@app.get("/api/doses")
def doses(patient_id:int|None=None,days:int=Query(7,ge=1,le=365),u=U):
    with db() as d:
        pid=patient_access(d,u,patient_id)
        return d.all("SELECT * FROM doses WHERE patient_id=? AND due_at>=? AND status<>'cancelled' ORDER BY due_at DESC",(pid,iso(now()-timedelta(days=days))))
@app.post("/api/doses/{did}/action")
def dose_action(did:int,p:S.Action,u=U):
    require(u,"patient"); t=now()
    with db() as d:
        dose=d.one("SELECT * FROM doses WHERE id=? AND patient_id=?"+(" FOR UPDATE" if POSTGRES else ""),(did,u["id"]))
        if not dose: fail()
        if dose["status"] not in ("pending","snoozed"): fail("Dose already recorded",409)
        if dt(dose["due_at"])>t: fail("Dose is not due yet",400)
        snooze=iso(t+timedelta(minutes=p.minutes)) if p.status=="snoozed" else None
        d.execute("UPDATE doses SET status=?,snooze_until=?,acted_at=? WHERE id=?",(p.status,snooze,iso(t),did))
        if p.status=="taken": d.execute("UPDATE medicines SET stock=CASE WHEN stock>=? THEN stock-? ELSE 0 END WHERE id=?",(dose["quantity"],dose["quantity"],dose["medicine_id"]))
        if p.status=="missed": alert(d,u["id"],"missed",f"Missed dose recorded: {dose['medicine_name']}",f"missed:{did}",t)
        return d.one("SELECT * FROM doses WHERE id=?",(did,))
@app.get("/api/refills")
def refills(patient_id:int|None=None,u=U):
    with db() as d: return refill_estimates(d,patient_access(d,u,patient_id),now())
@app.get("/api/analytics")
def analytics(patient_id:int|None=None,days:int=Query(30,ge=1,le=365),u=U):
    with db() as d:
        pid=patient_access(d,u,patient_id)
        rows=d.all("SELECT status,due_at,medicine_name FROM doses WHERE patient_id=? AND due_at>=? AND due_at<=? AND status<>'cancelled'",(pid,iso(now()-timedelta(days=days)),iso(now())))
        from zoneinfo import ZoneInfo
        zone=ZoneInfo(d.one("SELECT timezone FROM users WHERE id=?",(pid,))["timezone"])
    counts={k:0 for k in ["pending","taken","missed","snoozed"]}; trend={}; per_med={}
    for r in rows:
        k=r["status"]; counts[k]+=1
        day=dt(r["due_at"]).astimezone(zone).date().isoformat()
        for collection,key in [(trend,day),(per_med,r["medicine_name"])]:
            bucket=collection.setdefault(key,{"taken":0,"missed":0})
            if k in bucket: bucket[k]+=1
    done=counts["taken"]+counts["missed"]
    return {"counts":counts,"adherence":round(100*counts["taken"]/done,1) if done else None,"trend":[{"date":k,**v} for k,v in sorted(trend.items())],"by_medicine":[{"name":k,**v} for k,v in per_med.items()]}
@app.get("/api/history.csv")
def history_csv(patient_id:int|None=None,days:int=Query(30,ge=1,le=365),u=U):
    rows=doses(patient_id,days,u)
    f=io.StringIO(); writer=csv.writer(f); writer.writerow(["Medicine","Due (UTC)","Quantity","Status","Recorded (UTC)"])
    for r in rows:
        name=r["medicine_name"]; name="'"+name if name.startswith(("=","+","-","@","\t","\r")) else name
        writer.writerow([name,r["due_at"],r["quantity"],r["status"],r["acted_at"]])
    return StreamingResponse(iter([f.getvalue()]),media_type="text/csv",headers={"Content-Disposition":"attachment; filename=pillsync-history.csv"})
@app.get("/api/notifications")
def notifications(u=U):
    with db() as d: return d.all("SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 200",(u["id"],))
@app.post("/api/notifications/read")
def read_notifications(u=U):
    with db() as d: d.execute("UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL",(iso(now()),u["id"]))
    return {"ok":True}
@app.post("/api/devices")
def device(p:S.Device,u=U):
    with db() as d: d.execute("INSERT INTO devices(token,user_id) VALUES(?,?) ON CONFLICT(token) DO UPDATE SET user_id=excluded.user_id",(p.token,u["id"]))
    return {"ok":True}
@app.delete("/api/devices")
def remove_device(p:S.Device,u=U):
    with db() as d: d.execute("DELETE FROM devices WHERE token=? AND user_id=?",(p.token,u["id"]))
    return {"ok":True}
@app.get("/api/preferences")
def preferences(u=U):
    with db() as d: return d.one("SELECT push,email,sms FROM preferences WHERE user_id=?",(u["id"],)) or {"push":True,"email":False,"sms":False}
@app.put("/api/preferences")
def save_preferences(p:S.Preferences,u=U):
    with db() as d: d.execute("INSERT INTO preferences VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET push=excluded.push,email=excluded.email,sms=excluded.sms",(u["id"],int(p.push),int(p.email),int(p.sms)))
    return p
@app.post("/api/ocr")
async def ocr(file:UploadFile=File(...),u=U):
    require(u,"patient")
    if file.content_type not in ("image/jpeg","image/png","image/webp","application/pdf"): fail("Use PNG, JPEG, WebP or PDF",415)
    data=await file.read(10*1024*1024+1)
    if len(data)>10*1024*1024: fail("Maximum file size is 10 MB",413)
    return await asyncio.to_thread(extract,data,file.content_type)
@app.get("/api/prescriptions")
def prescriptions(u=U):
    require(u,"patient")
    with db() as d: return d.all("SELECT * FROM prescriptions WHERE patient_id=? ORDER BY id DESC",(u["id"],))
@app.post("/api/prescriptions",status_code=201)
def save_rx(p:S.Prescription,u=U):
    require(u,"patient")
    with db() as d:
        pid=d.insert("INSERT INTO prescriptions(patient_id,label,extracted_text,expires_on,created_at) VALUES(?,?,?,?,?)",(u["id"],p.label,p.extracted_text,str(p.expires_on) if p.expires_on else None,iso(now())))
        return d.one("SELECT * FROM prescriptions WHERE id=?",(pid,))
@app.delete("/api/prescriptions/{rid}")
def remove_rx(rid:int,u=U):
    require(u,"patient")
    with db() as d:
        if not d.execute("DELETE FROM prescriptions WHERE id=? AND patient_id=?",(rid,u["id"])).rowcount: fail()
    return {"ok":True}
