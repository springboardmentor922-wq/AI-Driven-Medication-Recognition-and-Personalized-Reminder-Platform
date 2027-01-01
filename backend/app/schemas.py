from datetime import date, time
from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from pydantic import BaseModel, Field, field_validator, model_validator
class Register(BaseModel):
    name: str=Field(min_length=1,max_length=100)
    email: str=Field(min_length=5,max_length=254)
    password: str=Field(min_length=8,max_length=128)
    role: Literal["patient","caregiver"]="patient"
    @field_validator("email")
    @classmethod
    def email_valid(cls,v):
        v=v.strip().lower()
        if v.count("@")!=1 or "." not in v.split("@")[1] or " " in v: raise ValueError("Invalid email")
        return v
class Login(BaseModel):
    email:str
    password:str=Field(max_length=128)
class Profile(BaseModel):
    name:str=Field(min_length=1,max_length=100)
    phone:str=Field(default="",max_length=40)
    dob:date|None=None
    conditions:str=Field(default="",max_length=1000)
    timezone:str="Asia/Kolkata"
    @field_validator("timezone")
    @classmethod
    def valid_zone(cls,v):
        try: ZoneInfo(v)
        except (ZoneInfoNotFoundError,ValueError): raise ValueError("Unknown timezone")
        return v
    @field_validator("dob")
    @classmethod
    def valid_dob(cls,v):
        if v and v>date.today(): raise ValueError("Date of birth cannot be in the future")
        return v
class Medicine(BaseModel):
    name:str=Field(min_length=1,max_length=150)
    kind:Literal["Tablet","Capsule","Syrup","Injection","Drops","Other"]="Tablet"
    strength:str=Field(default="",max_length=100)
    stock:float=Field(ge=0,le=1000000,allow_inf_nan=False)
    condition:str=Field(default="",max_length=150)
    instructions:str=Field(default="",max_length=2000)
    start_date:date
    end_date:date|None=None
    active:bool=True
    @model_validator(mode="after")
    def dates(self):
        if self.end_date and self.end_date<self.start_date: raise ValueError("End date precedes start")
        return self
class Schedule(BaseModel):
    medicine_id:int
    quantity:float=Field(gt=0,le=10000,allow_inf_nan=False)
    times:list[time]=Field(min_length=1,max_length=12)
    days:list[Literal[0,1,2,3,4,5,6]]=Field(min_length=1,max_length=7)
    start_date:date
    end_date:date|None=None
    active:bool=True
    @model_validator(mode="after")
    def check(self):
        if self.end_date and self.end_date<self.start_date: raise ValueError("End date precedes start")
        if len(set(self.times))!=len(self.times) or any(t.second or t.microsecond or t.tzinfo for t in self.times): raise ValueError("Use unique local minute timings")
        if len(set(self.days))!=len(self.days): raise ValueError("Duplicate days")
        return self
class Action(BaseModel):
    status:Literal["taken","missed","snoozed"]
    minutes:int=Field(default=10,ge=1,le=120)
class Assignment(BaseModel):
    caregiver_id:int
    patient_id:int
class Active(BaseModel): active:bool
class Device(BaseModel): token:str=Field(min_length=10,max_length=4096)
class Preferences(BaseModel):
    push:bool=True
    email:bool=False
    sms:bool=False
class Prescription(BaseModel):
    label:str=Field(min_length=1,max_length=150)
    extracted_text:str=Field(max_length=20000)
    expires_on:date|None=None
