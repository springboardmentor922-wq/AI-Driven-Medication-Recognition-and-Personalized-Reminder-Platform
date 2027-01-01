import os, tempfile
from pathlib import Path
from datetime import timedelta
import pytest
os.environ["DATABASE_URL"]="sqlite:///"+str(Path(tempfile.mkdtemp())/"test.db")
os.environ["JWT_SECRET"]="test-secret-only-not-used-in-production-"*2
os.environ["ADMIN_EMAIL"]="admin@example.test"
os.environ["ADMIN_PASSWORD"]="TestingAdminPassword!"
os.environ["SCHEDULER_ENABLED"]="0"
from fastapi.testclient import TestClient
from app.main import app
from app.db import db
from app.engine import now, iso, tick

@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c: yield c
def register(c,email,role="patient"):
    r=c.post("/api/auth/register",json={"name":email.split("@")[0],"email":email,"password":"Testpass123!","role":role})
    assert r.status_code==201,r.text
    return {"Authorization":"Bearer "+r.json()["access_token"]}
def login(c,email,password):
    r=c.post("/api/auth/login",json={"email":email,"password":password});assert r.status_code==200,r.text
    return {"Authorization":"Bearer "+r.json()["access_token"]}
def me(c,h):return c.get("/api/me",headers=h).json()
def test_full_workflow(client):
    c=client
    assert c.get("/api/medicines").status_code==401
    p=register(c,"patient@example.test")
    other=register(c,"other@example.test")
    caregiver=register(c,"caregiver@example.test","caregiver")
    admin=login(c,"admin@example.test","TestingAdminPassword!")
    pid=me(c,p)["id"];cid=me(c,caregiver)["id"]
    assert c.post("/api/auth/register",json={"name":"x","email":"patient@example.test","password":"Testpass123!","role":"patient"}).status_code==409
    assert c.post("/api/auth/register",json={"name":"x","email":"x@example.test","password":"Testpass123!","role":"admin"}).status_code==422
    assert c.post("/api/auth/login",json={"email":"patient@example.test","password":"wrong"}).status_code==401
    assert c.get("/api/admin/users",headers=p).status_code==403
    assert c.get(f"/api/medicines?patient_id={pid}",headers=caregiver).status_code==403
    assert c.post("/api/admin/assignments",headers=admin,json={"caregiver_id":cid,"patient_id":pid}).status_code==200
    assert c.get(f"/api/medicines?patient_id={pid}",headers=caregiver).status_code==200
    assert c.get(f"/api/medicines?patient_id={pid}",headers=other).status_code==403
    assert c.put("/api/me",headers=p,json={"name":"Patient One","timezone":"UTC","phone":"", "conditions":""}).status_code==200
    day=now().date().isoformat()
    body={"name":"Demo medication","kind":"Tablet","strength":"Sample","stock":8,"condition":"","instructions":"Demo only","start_date":day}
    m=c.post("/api/medicines",headers=p,json=body);assert m.status_code==201,m.text
    mid=m.json()["id"]
    assert c.get(f"/api/medicines/{mid}",headers=other).status_code==404
    assert c.put(f"/api/medicines/{mid}",headers=p,json={**body,"stock":7}).status_code==200
    due=now()-timedelta(minutes=1)
    start=due.date().isoformat()
    if start!=day:
        c.put(f"/api/medicines/{mid}",headers=p,json={**body,"stock":7,"start_date":start})
    s=c.post("/api/schedules",headers=p,json={"medicine_id":mid,"quantity":1,"times":[due.strftime("%H:%M")],"days":[0,1,2,3,4,5,6],"start_date":start})
    assert s.status_code==201,s.text
    sid=s.json()["id"]
    assert c.post("/api/schedules",headers=p,json={"medicine_id":mid,"quantity":1,"times":[due.strftime("%H:%M")],"days":[0,1,2,3,4,5,6],"start_date":start}).status_code==409
    with db() as d:
        d.execute("UPDATE schedules SET created_at=? WHERE id=?",(iso(due-timedelta(hours=1)),sid))
    tick();tick()
    doses=c.get("/api/doses",headers=p).json()
    assert len(doses)==1,doses
    did=doses[0]["id"];assert doses[0]["status"]=="pending"
    assert c.post(f"/api/doses/{did}/action",headers=other,json={"status":"taken"}).status_code==404
    assert c.post(f"/api/doses/{did}/action",headers=p,json={"status":"snoozed","minutes":10}).status_code==200
    assert c.post(f"/api/doses/{did}/action",headers=p,json={"status":"taken"}).status_code==200
    assert c.post(f"/api/doses/{did}/action",headers=p,json={"status":"taken"}).status_code==409
    assert c.get(f"/api/medicines/{mid}",headers=p).json()["stock"]==6
    assert c.get("/api/analytics",headers=p).json()["adherence"]==100
    assert c.get("/api/refills",headers=p).json()[0]["days_left"]==6
    assert "Demo medication" in c.get("/api/history.csv",headers=p).text
    assert c.get("/api/notifications",headers=p).json()
    assert c.post("/api/notifications/read",headers=p).status_code==200
    assert c.post("/api/prescriptions",headers=p,json={"label":"Demo","extracted_text":"Sample"}).status_code==201
    assert c.get("/api/prescriptions",headers=other).json()==[]
    assert c.delete(f"/api/medicines/{mid}",headers=p).status_code==200
    assert c.get(f"/api/medicines/{mid}",headers=p).json()["active"]==0
    assert c.delete(f"/api/admin/assignments/{cid}/{pid}",headers=admin).status_code==200
    assert c.get(f"/api/analytics?patient_id={pid}",headers=caregiver).status_code==403
    assert c.patch(f"/api/admin/users/{pid}",headers=admin,json={"active":False}).status_code==200
    assert c.get("/api/me",headers=p).status_code==401

def test_missed_and_refill_alert(client):
    c=client;p=register(c,"missed@example.test");pid=me(c,p)["id"]
    c.put("/api/me",headers=p,json={"name":"Missed demo","timezone":"UTC"})
    due=now()-timedelta(hours=4)
    day=due.date().isoformat()
    mid=c.post("/api/medicines",headers=p,json={"name":"Demo refill","stock":2,"start_date":day}).json()["id"]
    s=c.post("/api/schedules",headers=p,json={"medicine_id":mid,"quantity":1,"times":[due.strftime("%H:%M")],"days":[0,1,2,3,4,5,6],"start_date":day}).json()
    with db() as d: d.execute("UPDATE schedules SET created_at=? WHERE id=?",(iso(due-timedelta(hours=1)),s["id"]))
    tick();tick()
    rows=c.get("/api/doses",headers=p).json()
    assert any(d["status"]=="missed" for d in rows)
    inbox=c.get("/api/notifications",headers=p).json()
    assert any(n["kind"]=="missed" for n in inbox)
    assert any(n["kind"]=="refill" for n in inbox)
    assert len({n["event_key"] for n in inbox})==len(inbox)

def test_ocr(client):
    import shutil, io
    from PIL import Image, ImageDraw, ImageFont
    if not shutil.which("tesseract"): pytest.skip("Tesseract unavailable")
    h=register(client,"ocr@example.test")
    img=Image.new("RGB",(800,180),"white");draw=ImageDraw.Draw(img)
    try: font=ImageFont.truetype("DejaVuSans.ttf",48)
    except OSError: font=ImageFont.load_default()
    draw.text((25,35),"SAMPLE LABEL 500 mg",fill="black",font=font)
    buf=io.BytesIO();img.save(buf,format="PNG")
    r=client.post("/api/ocr",headers=h,files={"file":("sample.png",buf.getvalue(),"image/png")})
    assert r.status_code==200,r.text
    assert r.json()["review_required"] is True
    assert "500" in r.json()["text"],r.json()
