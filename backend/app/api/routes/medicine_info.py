from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_active_user
from app.services.medicine_info import search_medicine_info

router = APIRouter(prefix="/medicine-info", tags=["medicine-info"])


@router.get("")
def get_medicine_info(name: str, _user=Depends(get_current_active_user)):
    result = search_medicine_info(name)
    if not result.get("found"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=result.get("error", "Not found"))
    return result
