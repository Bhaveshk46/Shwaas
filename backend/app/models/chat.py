"""Grounded chat schemas with safety guards and context integration."""

from typing import List, Optional

from pydantic import BaseModel, Field


class ChatMessageItem(BaseModel):
    role: str = Field(description="'user' or 'assistant'")
    content: str = Field(max_length=1000)


class GroundedChatRequest(BaseModel):
    """Chat message payload grounded in live AQI and profile."""

    message: str = Field(min_length=1, max_length=500)
    current_aqi: int = Field(ge=0, le=1000)
    city_name: str = Field(default="Urban Area", max_length=100)
    household_summary: Optional[str] = Field(default=None, max_length=250)
    language: str = Field(default="en", description="'en' for English or 'hi' for Hindi")
    history: List[ChatMessageItem] = Field(default=[], max_length=10)


class GroundedChatResponse(BaseModel):
    """Safe, grounded response strictly adhering to air quality facts and safety bounds."""

    reply: str
    suggested_followups: List[str] = []
    safety_disclaimer_triggered: bool = False
    model_used: str
