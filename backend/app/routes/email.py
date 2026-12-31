
from fastapi import APIRouter, Depends, HTTPException
from fastapi_mail import FastMail

from app.dependencies import get_current_user
from app.roles import require_roles
from app.models.user import User
from app.email_service import send_medication_email

router = APIRouter(
    prefix="/patient/email",
    tags=["Patient Email Notifications"]
)

@router.post("/test")
async def send_test_email(
    current_user: User = Depends(get_current_user),
    role: str = Depends(require_roles("Patient"))
):
    try:
        await send_medication_email(
            recipient=current_user.email,
            medication_name="Paracetamol",
            dosage="650 mg",
            reminder_time="09:00 AM"
        )

        return {
            "message": "Test medication reminder email sent successfully.",
            "recipient": current_user.email
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail="Unable to send email. Please check your Gmail configuration."
        )
