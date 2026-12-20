from typing import Literal, Annotated
from pydantic import BaseModel, ConfigDict, Field, model_validator

ID = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,32}$")]
Cost = Annotated[int, Field(ge=0, le=100_000_000)]
Index = Annotated[int, Field(ge=0, le=48)]
Label = Annotated[str, Field(min_length=1, max_length=80)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=True)


class Venue(Record):
    id: ID
    name: Label
    capacity: int = Field(gt=0, le=100000)
    cost: Cost
    slots: list[Index]
    equipment: list[ID]


class Volunteer(Record):
    id: ID
    slots: list[Index]


class Event(Record):
    id: ID
    name: Label
    attendance: int = Field(gt=0, le=100000)
    staff: int = Field(gt=0, le=500)
    cost: Cost
    deposit: Cost = 0
    priority: int = Field(ge=1, le=5)
    slots: list[Index] = Field(min_length=1)
    preferred: ID
    equipment: list[ID]
    speaker: ID | None = None

    @model_validator(mode="after")
    def check_cost(self):
        if self.deposit > self.cost:
            raise ValueError("Deposit exceeds operating cost")
        return self


class Update(Record):
    kind: Literal["speaker", "closure", "budget", "advance"]
    at: Index
    targets: list[ID] = []
    amount: Cost | None = None

    @model_validator(mode="after")
    def check_payload(self):
        if (self.kind == "budget") != (self.amount is not None):
            raise ValueError("Only budget changes require an absolute amount")
        if bool(self.targets) != (self.kind in ("speaker", "closure")) or len(
            set(self.targets)
        ) != len(self.targets):
            raise ValueError(
                "Provide distinct targets only for closures or speaker cancellations"
            )
        return self


class Festival(Record):
    name: Label
    attendees: int = Field(gt=0, le=100000)
    budget: Cost
    slots: list[Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]] = Field(
        min_length=1, max_length=48
    )
    minutes: int = Field(ge=1, le=720)
    venues: list[Venue] = Field(min_length=1, max_length=40)
    volunteers: list[Volunteer] = Field(min_length=1, max_length=500)
    events: list[Event] = Field(min_length=1, max_length=150)

    @model_validator(mode="after")
    def references(self):
        times = [int(t[:2]) * 60 + int(t[3:]) for t in self.slots]
        if times[-1] + self.minutes > 1440 or any(
            b - a < self.minutes for a, b in zip(times, times[1:])
        ):
            raise ValueError("Use ordered non-overlapping time blocks within one day")
        for group in (self.venues, self.events, self.volunteers):
            if len({v.id for v in group}) != len(group):
                raise ValueError("Duplicate IDs within a resource group")
            for v in group:
                if len(set(v.slots)) != len(v.slots) or any(
                    i >= len(times) for i in v.slots
                ):
                    raise ValueError(f"Invalid slots for {v.id}")
        for e in self.events:
            if e.preferred not in {v.id for v in self.venues}:
                raise ValueError(f"Unknown preferred room for {e.id}")
        return self
