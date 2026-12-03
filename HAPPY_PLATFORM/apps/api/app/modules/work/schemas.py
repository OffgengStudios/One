from datetime import datetime
from typing import Annotated, Literal, Self
from uuid import UUID

from pydantic import BaseModel, Field, model_validator

Short = Annotated[str, Field(min_length=1, max_length=200)]
Long = Annotated[str, Field(min_length=1, max_length=4000)]
Code = Annotated[str, Field(min_length=1, max_length=50, pattern=r"^[A-Z][A-Z0-9_]*$")]
TaskStatus = Literal["OPEN", "IN_PROGRESS", "BLOCKED", "COMPLETED", "CANCELLED"]
Priority = Literal["LOW", "NORMAL", "HIGH", "URGENT"]


class TaskCreate(BaseModel):
    title: Short
    description: Long | None = None
    priority: Priority = "NORMAL"
    owner_user_id: UUID | None = None
    owner_team: Code | None = None
    due_at: datetime | None = None
    entity_type: Code | None = None
    entity_id: UUID | None = None

    @model_validator(mode="after")
    def valid_reference(self) -> Self:
        if (self.entity_type is None) != (self.entity_id is None):
            raise ValueError("Entity type and ID must be provided together.")
        return self


class TaskUpdate(TaskCreate):
    status: TaskStatus
    version: int = Field(ge=1)


class VersionInput(BaseModel):
    version: int = Field(ge=1)


class HandoffCreate(BaseModel):
    from_workstream: Code
    to_workstream: Code
    entity_type: Code
    entity_id: UUID
    reason: Long
    assigned_to: UUID | None = None


class HandoffReturn(VersionInput):
    reason: Long


ListKey = Literal["employers", "vacancies", "participants", "pipeline"]
ViewName = Annotated[str, Field(min_length=1, max_length=80)]


def _clean_filters(value: dict[str, str | bool]) -> dict[str, str | bool]:
    if len(value) > 20:
        raise ValueError("A view can hold at most 20 filters.")
    for key, item in value.items():
        if not (1 <= len(key) <= 40 and key.replace("_", "").isalnum() and key.islower()):
            raise ValueError("Filter names must be short lowercase words.")
        if isinstance(item, str) and len(item) > 200:
            raise ValueError("Filter values must be 200 characters or fewer.")
    # Empty values are noise: drop them so views compare cleanly.
    return {key: item for key, item in value.items() if item not in ("", False)}


class SavedViewCreate(BaseModel):
    list_key: ListKey
    name: ViewName
    filters: dict[str, str | bool] = Field(default_factory=dict)
    shared: bool = False

    @model_validator(mode="after")
    def tidy(self) -> Self:
        self.name = self.name.strip()
        if not self.name:
            raise ValueError("Name the view.")
        self.filters = _clean_filters(self.filters)
        return self


class SavedViewUpdate(BaseModel):
    name: ViewName | None = None
    filters: dict[str, str | bool] | None = None
    shared: bool | None = None

    @model_validator(mode="after")
    def tidy(self) -> Self:
        if self.name is not None:
            self.name = self.name.strip()
            if not self.name:
                raise ValueError("Name the view.")
        if self.filters is not None:
            self.filters = _clean_filters(self.filters)
        return self
