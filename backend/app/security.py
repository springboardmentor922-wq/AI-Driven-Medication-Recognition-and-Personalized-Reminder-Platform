import hashlib, secrets, hmac, jwt
from datetime import datetime, timezone, timedelta
from fastapi import Depends, HTTPException
from fastapi.security import OAuth2PasswordBearer
from .config import SECRET
from .db import db
oauth = OAuth2PasswordBearer(tokenUrl="/api/auth/token")
def hash_password(password):
    salt = secrets.token_hex(16)
    return salt + "$" + hashlib.pbkdf2_hmac("sha256",password.encode(),salt.encode(),600000).hex()
def verify(password, encoded):
    salt, digest = encoded.split("$",1)
    return hmac.compare_digest(digest,hashlib.pbkdf2_hmac("sha256",password.encode(),salt.encode(),600000).hex())
def token(user_id):
    return jwt.encode({"sub":str(user_id),"exp":datetime.now(timezone.utc)+timedelta(hours=8)},SECRET,algorithm="HS256")
def current_user(value=Depends(oauth)):
    try:
        uid = int(jwt.decode(value,SECRET,algorithms=["HS256"],options={"require":["exp","sub"]})["sub"])
    except (jwt.PyJWTError, ValueError, TypeError):
        raise HTTPException(401,"Invalid or expired session")
    import hashlib
    with db() as d:
        if d.one("SELECT digest FROM revoked WHERE digest=?",(hashlib.sha256(value.encode()).hexdigest(),)): raise HTTPException(401,"Session ended")
    with db() as d: user=d.one("SELECT * FROM users WHERE id=? AND active=1",(uid,))
    if not user: raise HTTPException(401,"Account unavailable")
    return user
def public(user): return {k:v for k,v in user.items() if k!="password"}
def require(user, role):
    if user["role"] != role: raise HTTPException(403,"Not permitted")
def patient_access(d,user,pid=None):
    if user["role"]=="patient" and (pid is None or pid==user["id"]): return user["id"]
    if user["role"]=="caregiver" and pid and d.one("SELECT a.patient_id FROM assignments a JOIN users u ON u.id=a.patient_id WHERE a.caregiver_id=? AND a.patient_id=? AND u.active=1",(user["id"],pid)): return pid
    raise HTTPException(403,"Patient access denied")
