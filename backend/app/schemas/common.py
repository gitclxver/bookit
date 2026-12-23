from datetime import time
from typing import Annotated
from zoneinfo import available_timezones
from pydantic import AfterValidator, BaseModel, ConfigDict


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError("Enter a timezone such as Africa/Windhoek.")
    return value


def _without_offset(value: time) -> time:
    if value.tzinfo is not None:
        raise ValueError("Send the local time without a timezone.")
    return value


Timezone = Annotated[str, AfterValidator(_known_timezone)]
LocalTime = Annotated[time, AfterValidator(_without_offset)]

class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)
