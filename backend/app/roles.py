
from fastapi import Depends, HTTPException, status

from app.dependencies import get_current_user_role


def require_roles(*allowed_roles: str):
    """
    Allow access only to users with one of the specified roles.
    """

    def role_checker(
        current_role: str = Depends(get_current_user_role)
    ):
        if current_role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access this resource."
            )

        return current_role

    return role_checker
