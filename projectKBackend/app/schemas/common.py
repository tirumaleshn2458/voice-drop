from pydantic import BaseModel


class ApiSuccessEnvelope(BaseModel):
    status: str = "success"
    message: str = ""
    data: dict | list | None = None


class ApiErrorEnvelope(BaseModel):
    status: str = "failed"
    message: str
    reason: str
