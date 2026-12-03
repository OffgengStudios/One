"""Advisory candidate-to-vacancy scoring shared by suggestions and the pipeline board."""

from typing import Any

from app.modules.demand.models import Requirement
from app.modules.supply.models import Participant, Person


def _fold(value: Any) -> Any:
    # Codes and place names are entered by people; compare text without case or padding.
    return value.strip().casefold() if isinstance(value, str) else value


def _matches(actual: Any, operator: str, expected: Any) -> bool:
    if operator == "IN":
        options = expected if isinstance(expected, list) else [expected]
        return _fold(actual) in {_fold(option) for option in options}
    if operator == "EQ":
        return bool(_fold(actual) == _fold(expected))
    if actual is None:
        return False
    return bool(actual >= expected if operator == "GTE" else actual <= expected)


def _match_explanation(
    participant: Participant,
    person: Person,
    requirements: list[Requirement],
    skills: set[str],
) -> dict[str, Any]:
    if not requirements:
        return {
            "match_strength": None,
            "positive_reasons": [],
            "potential_gaps": ["Vacancy criteria have not been configured."],
            "meets_required_criteria": True,
            "confidence": "LOW",
        }
    participant_fields = {
        key: getattr(participant, key)
        for key in (
            "readiness_status",
            "availability_status",
            "education_status",
            "employment_status",
            "sector_code",
            "industry_code",
            "job_type",
            "job_role",
            "work_region_code",
            "work_district_code",
            "work_community",
        )
        if hasattr(participant, key)
    }
    location_fields = {
        "region_code": person.region_code,
        "district_code": person.district_code,
        "community": person.community,
    }
    positive: list[str] = []
    gaps: list[str] = []
    required_unmet = 0
    earned = total = known = 0.0
    for criterion in requirements:
        weight = float(criterion.weight)
        total += weight
        name = criterion.criterion_key.replace("_", " ")
        if criterion.criterion_type.upper() in {"SKILL", "SKILLS"}:
            # A skill criterion names the skill in its key, its value, or a list of values.
            values = (
                criterion.value_json
                if isinstance(criterion.value_json, list)
                else [criterion.value_json]
            )
            wanted = {
                str(value).casefold()
                for value in values
                if isinstance(value, str) and value.strip()
            } or {criterion.criterion_key.casefold()}
            matched = (
                wanted <= skills
                if criterion.operator == "EQ" and len(wanted) > 1
                else bool(wanted & skills)
            )
            known += weight
        else:
            fields = (
                location_fields
                if criterion.criterion_type.upper() == "LOCATION"
                else participant_fields
            )
            actual = fields.get(criterion.criterion_key)
            matched = _matches(actual, criterion.operator, criterion.value_json)
            if actual is not None:
                known += weight
        if matched:
            earned += weight
            positive.append(f"Matches {name}.")
        elif criterion.is_required:
            required_unmet += 1
            gaps.append(f"Required {name} is missing or does not match.")
        else:
            gaps.append(f"Preferred {name} is not confirmed.")
    confidence_ratio = known / total if total else 0
    return {
        "match_strength": round(earned / total * 100) if total else None,
        "positive_reasons": positive,
        "potential_gaps": gaps,
        "meets_required_criteria": required_unmet == 0,
        "confidence": "HIGH"
        if confidence_ratio >= 0.8
        else "MEDIUM"
        if confidence_ratio >= 0.5
        else "LOW",
    }
