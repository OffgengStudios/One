"""Mapping rules for the HAMIS DQA v2 workbook."""

from datetime import date
from decimal import Decimal

import pytest

from app.core.config import settings
from app.modules.reporting import dqa


def test_sheet_headings_match_the_official_template():
    assert [len(dqa.HEADERS[name]) for name in dqa.HEADERS] == [41, 28, 29]
    assert dqa.HEADERS[dqa.ONBOARDING][28] == "Guarantor's  Name"
    assert dqa.HEADERS[dqa.EMPLOYMENT][3] == "Start Date (YYYY\u2013MM\u2013DD)"


def test_programme_period_uses_calendar_quarters(monkeypatch):
    monkeypatch.setattr(settings, "programme_first_year", 2024)
    assert dqa.period_label(date(2026, 7, 3)) == "Y3Q3"
    assert dqa.period_label(date(2024, 1, 1)) == "Y1Q1"
    assert dqa.period_label(date(2023, 12, 31)) is None
    assert dqa.period_label(None) is None


@pytest.mark.parametrize(
    ("age", "expected"),
    [(14, None), (15, "Youth"), (35, "Youth"), (36, "Non-Youth"), (None, None)],
)
def test_age_type(age, expected):
    assert dqa.age_type(age) == expected


@pytest.mark.parametrize(
    ("amount", "frequency", "expected"),
    [
        (Decimal("0"), "MONTHLY", "None"),
        (Decimal("200"), "MONTHLY", "1 - 200"),
        (Decimal("1000"), "MONTHLY", "701 - 1,000"),
        (Decimal("1000.01"), "MONTHLY", "1,000 - 1,200"),
        (Decimal("2000"), "MONTHLY", "1,701 - 2,000"),
        (Decimal("2000.01"), "MONTHLY", "Above 2,000"),
        (Decimal("50"), "DAILY", None),
        (None, "MONTHLY", None),
    ],
)
def test_income_bands(amount, frequency, expected):
    assert dqa.income_band(amount, frequency) == expected


def test_income_in_another_currency_is_left_blank():
    assert dqa.income_band(Decimal("500"), "MONTHLY", "USD") is None


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("WASSCE", "SHS"),
        ("HND", "Technical"),
        ("Degree", "University"),
        ("BECE", "JHS"),
        ("Masters degree", "University"),
        ("Something else", "Something else"),
        (None, None),
    ],
)
def test_education_mapping(raw, expected):
    assert dqa.education_label(raw) == expected
