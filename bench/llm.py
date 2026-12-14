"""The Claude calls both systems share: one to answer, one to grade.

The answer call is identical for both systems (model, prompt, settings, token budget), so
any gap comes from which passages retrieval chose. The grader compares the answer with the
benchmark's reference answer and never sees which system wrote it.
"""
import os
import time
from dataclasses import dataclass
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from pydantic import BaseModel

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

ANSWER_MODEL = os.environ.get("ANSWER_MODEL", "claude-sonnet-5-5")
JUDGE_MODEL = "claude-sonnet-5-5"
# USD per million tokens (Anthropic first-party price list).
PRICE = {"claude-sonnet-5-5": (2.00, 10.00), "claude-haiku-5-5": (0.10, 0.50)}

ANSWER_SYSTEM = (
    "You answer questions about financial regulation using only the rulebook excerpts provided. "
    "Rules often depend on other rules they cite; when an excerpt cites another rule that is also "
    "provided, use both. Answer in at most 150 words and cite the rule numbers you rely on. "
    "If the excerpts do not contain the answer, say so."
)
JUDGE_SYSTEM = (
    "You grade an answer to a regulatory question against a reference answer. The reference "
    "combines two rules. Mark correct only if the answer states the substance of BOTH parts of "
    "the reference and contradicts neither. Wording and citation style do not matter."
)

client = anthropic.Anthropic()


class Grade(BaseModel):
    covers_first_rule: bool
    covers_second_rule: bool
    contradicts_reference: bool


@dataclass
class Call:
    text: str
    input_tokens: int
    output_tokens: int
    seconds: float
    model: str

    @property
    def cost(self) -> float:
        cin, cout = PRICE[self.model]
        return (self.input_tokens * cin + self.output_tokens * cout) / 1e6


def answer(question: str, context: str) -> Call:
    start = time.perf_counter()
    r = client.messages.create(
        model=ANSWER_MODEL, max_tokens=4000, system=ANSWER_SYSTEM, output_config={"effort": "low"},
        messages=[{"role": "user", "content": f"<excerpts>\n{context}\n</excerpts>\n\nQuestion: {question}"}],
    )
    text = "".join(b.text for b in r.content if b.type == "text")
    return Call(text, r.usage.input_tokens, r.usage.output_tokens, time.perf_counter() - start, ANSWER_MODEL)


def grade(question: str, reference: str, candidate: str) -> tuple[Grade, Call]:
    start = time.perf_counter()
    r = client.messages.parse(
        model=JUDGE_MODEL, max_tokens=2000, system=JUDGE_SYSTEM, output_config={"effort": "low"},
        messages=[{"role": "user", "content":
                   f"Question: {question}\n\n<reference>\n{reference}\n</reference>\n\n<answer>\n{candidate}\n</answer>"}],
        output_format=Grade,
    )
    g = r.parsed_output or Grade(covers_first_rule=False, covers_second_rule=False, contradicts_reference=True)
    return g, Call("", r.usage.input_tokens, r.usage.output_tokens, time.perf_counter() - start, JUDGE_MODEL)
