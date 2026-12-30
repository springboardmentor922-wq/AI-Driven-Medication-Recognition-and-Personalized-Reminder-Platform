from pydantic import BaseModel, ConfigDict, Field, field_validator


class HealthConditionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=1, max_length=150)
    details: str | None = Field(default=None, max_length=4000)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        normalized = value.strip()
        if not normalized:
            raise ValueError("Condition name cannot be blank.")
        return normalized

    @field_validator("details")
    @classmethod
    def normalize_details(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class HealthConditionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=1, max_length=150)
    details: str | None = Field(default=None, max_length=4000)

    @field_validator("name", mode="before")
    @classmethod
    def reject_null_name(cls, value: object) -> object:
        if value is None:
            raise ValueError("Condition name cannot be null.")
        return value

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        if not normalized:
            raise ValueError("Condition name cannot be blank.")
        return normalized

    @field_validator("details")
    @classmethod
    def normalize_details(cls, value: str | None) -> str | None:
        return value.strip() or None if value is not None else None


class HealthConditionRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    name: str
    details: str | None
