from test_workflow import client, register
from app.nlp import medicines

def test_nlp():
    m = medicines("Tab. Metformin 500 mg BD")[0]
    assert (m["name"], m["strength"], m["frequency"]) == ("Metformin", "500 mg", "BD")

def test_sessions_reports_emergency(client):
    h = register(client, "extra@example.test")
    assert client.get("/api/reports", headers=h).json()["adherence"] is None
    assert client.post("/api/emergency", headers=h).status_code == 400
    assert client.post("/api/auth/logout", headers=h).status_code == 200
    assert client.get("/api/me", headers=h).status_code == 401
