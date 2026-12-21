from datetime import datetime,time,timedelta
from zoneinfo import ZoneInfo
from django.utils import timezone
from .models import DosageSchedule,ScheduledDose
APP_TZ=ZoneInfo("Asia/Kolkata")

def generate_doses_for_date(target_date):
    created=0
    schedules=DosageSchedule.objects.filter(is_active=True,medicine__is_active=True,start_date__lte=target_date).select_related("medicine")
    for schedule in schedules:
        if schedule.end_date and schedule.end_date < target_date: continue
        for hhmm in schedule.times:
            hour,minute=map(int,hhmm.split(":"))
            due=timezone.make_aware(datetime.combine(target_date,time(hour,minute)),APP_TZ)
            _,made=ScheduledDose.objects.get_or_create(schedule=schedule,due_at=due)
            created += int(made)
    return created

def generate_today_and_tomorrow():
    today=timezone.localdate()
    return generate_doses_for_date(today)+generate_doses_for_date(today+timedelta(days=1))
