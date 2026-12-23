import re
import unicodedata
from datetime import time
from typing import Annotated
from zoneinfo import available_timezones
from pydantic import AfterValidator, BaseModel, ConfigDict, EmailStr


def _known_timezone(value: str) -> str:
    if value not in available_timezones():
        raise ValueError("Enter a timezone such as Africa/Windhoek.")
    return value


def _without_offset(value: time) -> time:
    if value.tzinfo is not None:
        raise ValueError("Send the local time without a timezone.")
    return value


SYMBOLS = set("‘’‚“”„–—…•·°×÷±²³½¼¾£€¥¢§\u00a0")
HIDDEN = re.compile("[\u115f\u1160\u20d0-\u20ff\ufe00-\ufe0f]")


def _plain(value: str, digits: bool, lines: bool) -> bool:
    marks = 0
    for char in value:
        kind = unicodedata.category(char)
        marks = marks + 1 if kind.startswith("M") else 0
        if marks == 3:
            return False
        if char in "0123456789":
            if not digits:
                return False
        elif " " <= char <= "~" or char in SYMBOLS or (lines and char in "\t\r\n"):
            continue
        elif (
            not (kind.startswith("L") or kind in {"Mn", "Mc"} or (digits and kind == "Nd"))
            or HIDDEN.match(char)
            or unicodedata.normalize("NFKC", char) != unicodedata.normalize("NFC", char)
        ):
            return False
    return True


def _name(value: str) -> str:
    if not _plain(value, digits=False, lines=False):
        raise ValueError("Names can only have letters and symbols, without numbers or emojis.")
    return value


def _text(value: str) -> str:
    if not _plain(value, digits=True, lines=True):
        raise ValueError("Use only letters, numbers and symbols, without emojis.")
    return value


def _password(value: str) -> str:
    if not _plain(value, digits=True, lines=False):
        raise ValueError("Passwords can only have letters, numbers and symbols, without emojis.")
    return value


def _phone(value: str) -> str:
    if not re.fullmatch("[0-9 +()\\-./,\u00a0\u2011\u202a-\u202e]*", value):
        raise ValueError("Phone numbers can only have numbers, spaces and symbols such as + and -.")
    return value


def _email(value: str) -> str:
    if not re.fullmatch("[!-~]*", value):
        raise ValueError("Emails can only have plain letters, numbers and symbols.")
    return value


Name = Annotated[str, AfterValidator(_name)]
Text = Annotated[str, AfterValidator(_text)]
Password = Annotated[str, AfterValidator(_password)]
Phone = Annotated[str, AfterValidator(_phone)]
Email = Annotated[EmailStr, AfterValidator(_email)]
Timezone = Annotated[str, AfterValidator(_known_timezone)]
LocalTime = Annotated[time, AfterValidator(_without_offset)]

class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)
