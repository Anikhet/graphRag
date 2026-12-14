"""The one Claude call both systems share: same model, same prompt, same settings.

The only thing that differs between the vector baseline and the graph system is the
`context` string passed in, so any accuracy gap comes from retrieval alone.
"""
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import anthropic
from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

ANSWER_MODEL = "claude-sonnet-5-5"
# USD per million tokens (Anthropic first-party price list).
PRICE = {"claude-sonnet-5-5": (2.00, 10.00), "claude-haiku-5-5": (0.10, 0.50)}

SYSTEM = (
    "You answer clinical multiple-choice questions using only the guideline excerpts provided. "
    "Medical guidance changes over time: when excerpts disagree, follow the most recent guideline. "
    "If the excerpts do not support any option, choose the 'I do not know' option."
)

client = anthropic.Anthropic()


class Choice(BaseModel):
    answer: Literal["A", "B", "C", "D", "E"]


@dataclass
class Answer:
    letter: str
    input_tokens: int
    output_tokens: int
    seconds: float

    @property
    def cost(self) -> float:
        cin, cout = PRICE[ANSWER_MODEL]
        return (self.input_tokens * cin + self.output_tokens * cout) / 1e6


def answer(question: dict, context: str) -> Answer:
    options = "\n".join(f"{k}. {question[f'Choice_{k}']}" for k in "ABCDE")
    prompt = f"<excerpts>\n{context}\n</excerpts>\n\nQuestion: {question['Question']}\n\n{options}"
    start = time.perf_counter()
    response = client.messages.parse(
        model=ANSWER_MODEL,
        max_tokens=4000,
        system=SYSTEM,
        output_config={"effort": "low"},
        messages=[{"role": "user", "content": prompt}],
        output_format=Choice,
    )
    seconds = time.perf_counter() - start
    letter = response.parsed_output.answer if response.parsed_output else "E"
    return Answer(letter, response.usage.input_tokens, response.usage.output_tokens, seconds)
