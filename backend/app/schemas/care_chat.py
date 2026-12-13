from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CareChatMessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Message cannot be empty.")
        return value


class CareChatMessageResponse(BaseModel):
    id: int
    conversation_id: int
    sender_user_id: int
    content: str
    created_at: datetime
    read_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class CareChatConversationResponse(BaseModel):
    id: int
    participant_name: str
    participant_role: str
    last_message: str | None = None
    last_message_at: datetime | None = None
    unread_count: int = 0
