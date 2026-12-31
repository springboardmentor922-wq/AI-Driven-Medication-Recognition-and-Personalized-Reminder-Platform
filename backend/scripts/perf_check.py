"""Quick performance check (Milestone 4 'performance metrics').

Usage:  python scripts/perf_check.py http://localhost:8000 [users] [rounds]
Creates one throw-away patient per simulated user, then each user calls the main endpoints `rounds` times
in parallel. Prints requests/second and the median / 95th percentile latency per endpoint.
"""
import statistics as st
import sys
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import httpx

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000"
USERS = int(sys.argv[2]) if len(sys.argv) > 2 else 10
ROUNDS = int(sys.argv[3]) if len(sys.argv) > 3 else 20
ENDPOINTS = ["/dashboard/patient", "/medicines", "/doses/today", "/refills", "/analytics/adherence?days=30", "/notifications"]


def setup(i):
    email = f"perf-{uuid.uuid4().hex[:8]}@example.com"
    with httpx.Client(base_url=BASE, timeout=30) as c:
        c.post("/auth/register", json={"full_name": f"Perf {i}", "email": email, "password": "Passw0rdPerf1", "role": "patient"})
        token = c.post("/auth/login", json={"email": email, "password": "Passw0rdPerf1"}).json()["access_token"]
        h = {"Authorization": f"Bearer {token}"}
        for n in range(3):
            m = c.post("/medicines", headers=h, json={"name": f"Med{n}", "medicine_type": "tablet", "dosage": "10 mg", "total_quantity": 60, "frequency": 1, "start_date": time.strftime("%Y-%m-%d")}).json()
            c.post("/schedules", headers=h, json={"medicine_id": m["id"], "dose_amount": "1 tablet", "times": ["08:00"], "start_date": time.strftime("%Y-%m-%d")})
    return h


def worker(h):
    out = {e: [] for e in ENDPOINTS}
    errors = 0
    with httpx.Client(base_url=BASE, timeout=30, headers=h) as c:
        for _ in range(ROUNDS):
            for e in ENDPOINTS:
                t = time.perf_counter()
                r = c.get(e)
                out[e].append((time.perf_counter() - t) * 1000)
                errors += r.status_code >= 400
    return out, errors


if __name__ == "__main__":
    print(f"Target {BASE}: {USERS} concurrent users x {ROUNDS} rounds x {len(ENDPOINTS)} endpoints")
    headers = [setup(i) for i in range(USERS)]
    t0 = time.perf_counter()
    with ThreadPoolExecutor(USERS) as ex:
        results = list(ex.map(worker, headers))
    elapsed = time.perf_counter() - t0
    total = sum(len(v) for r, _ in results for v in r.values())
    print(f"\n{total} requests in {elapsed:.1f}s = {total / elapsed:.0f} requests/second, {sum(e for _, e in results)} errors\n")
    print(f"{'endpoint':34}{'median ms':>11}{'p95 ms':>9}")
    for e in ENDPOINTS:
        xs = sorted(x for r, _ in results for x in r[e])
        print(f"{e:34}{st.median(xs):11.0f}{xs[int(len(xs) * 0.95) - 1]:9.0f}")
