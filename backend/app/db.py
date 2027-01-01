import sqlite3
from contextlib import contextmanager
from .config import DATABASE_URL
POSTGRES = DATABASE_URL.startswith(("postgresql://", "postgres://"))
class DB:
    def __init__(self, conn): self.conn = conn
    def execute(self, sql, args=()):
        return self.conn.execute(sql.replace("?", "%s") if POSTGRES else sql, args)
    def one(self, sql, args=()):
        row = self.execute(sql,args).fetchone()
        return dict(row) if row else None
    def all(self, sql, args=()):
        return [dict(r) for r in self.execute(sql,args).fetchall()]
    def insert(self, sql, args=()):
        return self.one(sql + " RETURNING id", args)["id"]

@contextmanager
def db():
    if POSTGRES:
        import psycopg
        from psycopg.rows import dict_row
        conn = psycopg.connect(DATABASE_URL, row_factory=dict_row)
    else:
        conn = sqlite3.connect(DATABASE_URL.removeprefix("sqlite:///"), timeout=20)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("BEGIN IMMEDIATE")
    try:
        yield DB(conn)
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally: conn.close()

SCHEMA = [
"""CREATE TABLE IF NOT EXISTS users (
 id IDTYPE PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('patient','caregiver','admin')), active INTEGER NOT NULL DEFAULT 1,
 phone TEXT NOT NULL DEFAULT '', dob TEXT, conditions TEXT NOT NULL DEFAULT '', timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
 created_at TEXT NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS assignments (
 caregiver_id INTEGER NOT NULL REFERENCES users(id), patient_id INTEGER NOT NULL REFERENCES users(id), PRIMARY KEY(caregiver_id,patient_id))""",
"""CREATE TABLE IF NOT EXISTS medicines (
 id IDTYPE PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES users(id), name TEXT NOT NULL, kind TEXT NOT NULL,
 strength TEXT NOT NULL, stock REAL NOT NULL CHECK(stock>=0), condition TEXT NOT NULL, instructions TEXT NOT NULL,
 start_date TEXT NOT NULL, end_date TEXT, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS schedules (
 id IDTYPE PRIMARY KEY, medicine_id INTEGER NOT NULL REFERENCES medicines(id), quantity REAL NOT NULL CHECK(quantity>0),
 times TEXT NOT NULL, days TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT, active INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL)""",
"""CREATE TABLE IF NOT EXISTS doses (
 id IDTYPE PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES users(id), schedule_id INTEGER NOT NULL REFERENCES schedules(id),
 medicine_id INTEGER NOT NULL REFERENCES medicines(id), medicine_name TEXT NOT NULL, quantity REAL NOT NULL,
 due_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','taken','missed','snoozed','cancelled')),
 snooze_until TEXT, acted_at TEXT, UNIQUE(schedule_id,due_at))""",
"""CREATE TABLE IF NOT EXISTS notifications (
 id IDTYPE PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), kind TEXT NOT NULL, message TEXT NOT NULL,
 event_key TEXT NOT NULL, created_at TEXT NOT NULL, read_at TEXT, dispatched INTEGER NOT NULL DEFAULT 0,
 UNIQUE(user_id,event_key))""",
"""CREATE TABLE IF NOT EXISTS devices (
 token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id))""",
"""CREATE TABLE IF NOT EXISTS preferences (
 user_id INTEGER PRIMARY KEY REFERENCES users(id), push INTEGER NOT NULL DEFAULT 1, email INTEGER NOT NULL DEFAULT 0, sms INTEGER NOT NULL DEFAULT 0)""",
"""CREATE TABLE IF NOT EXISTS prescriptions (
 id IDTYPE PRIMARY KEY, patient_id INTEGER NOT NULL REFERENCES users(id), label TEXT NOT NULL, extracted_text TEXT NOT NULL,
 expires_on TEXT, created_at TEXT NOT NULL)""",
"CREATE TABLE IF NOT EXISTS revoked (digest TEXT PRIMARY KEY)",
"CREATE INDEX IF NOT EXISTS idx_doses_patient_due ON doses(patient_id,due_at)",
"CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id,created_at)",
]
def init():
    with db() as d:
        for sql in SCHEMA: d.execute(sql.replace("IDTYPE", "SERIAL" if POSTGRES else "INTEGER"))
