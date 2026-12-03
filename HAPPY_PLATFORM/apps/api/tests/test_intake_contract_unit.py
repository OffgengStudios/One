from app.integrations.intake.schemas import EmployerSubmission, ParticipantSubmission

# Payloads as built by the retired HAMIS form and employer portal before their removal.
LEGACY_HAMIS_PAYLOAD = {
    "submission_id": "00000000-0000-4000-8000-000000000001",
    "basic": {"first_name": "Synthetic", "surname": "Person"},
    "contact": {"phone_raw": "0241234567", "community": "Accra"},
    "education": [{"education_level": "Secondary"}],
    "employment": {"employment_status": "Unemployed"},
    "consent": {"accepted": True, "notice_version": "SYNTHETIC-1"},
    "reviewed": True,
}

LEGACY_EMPLOYER_PAYLOAD = {
    "submission_id": "00000000-0000-4000-8000-000000000002",
    "company_name": "Synthetic Employer",
    "sector": None,
    "industry": None,
    "region": None,
    "district": None,
    "city": None,
    "address": None,
    "website": None,
    "contact_name": "Synthetic Contact",
    "contact_role": None,
    "contact_phone": "0241234567",
    "contact_email": "synthetic@example.org",
    "partnership_start_date": None,
    "partnership_type": "RECRUITMENT",
    "consent_agreement": True,
    "consent_contact": True,
    "company_fax": "",
    "vacancies": [
        {
            "job_title": "Assistant",
            "location": "Tema",
            "employment_type": "FULL_TIME",
            "openings": 2,
            "description": None,
            "salary_min": "1500.00",
            "salary_max": None,
            "salary_frequency": "MONTHLY",
            "work_days": None,
            "work_hours": None,
            "deadline": None,
            "accommodation": False,
            "benefits": [],
            "requirements": [
                {
                    "criterion_type": "SKILLS",
                    "criterion_key": "SKILLS_0",
                    "operator": "EQ",
                    "value_json": "Excel",
                    "is_required": True,
                    "weight": 1,
                    "display_order": 1,
                }
            ],
        }
    ],
    "documents": [],
}


def test_legacy_hamis_payload_without_signature_or_ghana_card_is_rejected():
    import pytest
    from pydantic import ValidationError

    # The retired HAMIS form collected neither consent evidence, so the API must refuse it.
    with pytest.raises(ValidationError):
        ParticipantSubmission.model_validate(LEGACY_HAMIS_PAYLOAD)


def test_legacy_employer_payload_is_accepted_by_retained_schema():
    parsed = EmployerSubmission.model_validate(LEGACY_EMPLOYER_PAYLOAD)
    assert parsed.vacancies[0].openings == 2
    assert parsed.vacancies[0].requirements[0].value_json == "Excel"


def test_unijay_contract_rejects_invalid_or_privileged_identity_and_training():
    from uuid import uuid4

    import pytest
    from pydantic import ValidationError

    from app.integrations.intake.service import submitted_payload

    payload = {
        "submission_id": str(uuid4()),
        "basic": {"first_name": "Synthetic", "surname": "Person"},
        "contact": {"phone_raw": "0241234567", "community": "Accra"},
        "identity": {"government_id": "GHA-123456789-0"},
        "training_interests": ["CAREER_READINESS", "SOFT_SKILLS"],
        "consent": {
            "accepted": True,
            "notice_version": "SYNTHETIC-1",
            "signature": {"strokes": [[[0, 0], [500, 180]]]},
        },
        "reviewed": True,
    }
    parsed = ParticipantSubmission.model_validate(payload)
    assert "GHA-123456789-0" not in repr(parsed)
    assert submitted_payload(parsed)["identity"]["government_id"] == "GHA-123456789-0"
    for field, value in [
        ("identity", {"government_id": "INVALID"}),
        ("identity", {"government_id": "GHA-123456789-0", "government_id_type": "VOTER_ID"}),
        ("contact", {"phone_raw": "+447911123456", "community": "Accra"}),
        ("demographics", {"date_of_birth": "2100-01-01"}),
        ("demographics", {"date_of_birth": "1990-02-30"}),
        ("training_interests", ["CAREER_READINESS", "CAREER_READINESS"]),
        ("training_interests", ["VERIFIED_SKILL"]),
    ]:
        with pytest.raises(ValidationError):
            ParticipantSubmission.model_validate({**payload, field: value})
    unsigned = {**payload, "consent": {"accepted": True, "notice_version": "SYNTHETIC-1"}}
    without_card = {key: value for key, value in payload.items() if key != "identity"}
    for incomplete in (unsigned, without_card):
        with pytest.raises(ValidationError):
            ParticipantSubmission.model_validate(incomplete)


def test_happy_collect_employment_details_and_signature_are_accepted_and_preserved():
    from uuid import uuid4

    import pytest
    from pydantic import ValidationError

    from app.integrations.intake.service import submitted_payload

    signature = {"strokes": [[[0, 0], [500, 180], [1000, 360]]]}
    payload = {
        "submission_id": str(uuid4()),
        "basic": {
            "first_name": "Ama",
            "other_names": "Synthetic",
            "surname": "Mensah",
        },
        "contact": {"phone_raw": "0241234567", "community": "Madina"},
        "demographics": {"date_of_birth": "1990-01-02"},
        "identity": {"government_id": "GHA-123456789-0"},
        "employment": {
            "employment_status": "SELF_EMPLOYED",
            "current_occupation": "Tailor",
            "sector_code": "FASHION_TAILORING_TEXTILES",
            "work_community": "Adenta",
        },
        "supplemental": {
            "employmentStatus": "Self-employed",
            "employmentStatusOther": "",
            "workSector": "Fashion, tailoring & textiles",
            "workSectorOther": "",
            "incomeRange": "501-700",
            "workNearHome": "No",
        },
        "consent": {
            "accepted": True,
            "notice_version": "SYNTHETIC-1",
            "signature": signature,
        },
        "reviewed": True,
    }

    parsed = ParticipantSubmission.model_validate(payload)
    persisted = submitted_payload(parsed)
    assert persisted["consent"]["signature"]["strokes"] == signature["strokes"]
    assert persisted["employment"]["current_occupation"] == "Tailor"
    assert persisted["supplemental"]["incomeRange"] == "501-700"
    assert persisted["supplemental"]["workNearHome"] == "No"

    for strokes in (
        [[[1001, 0]]],
        [[[0, 361]]],
        [[]],
        [[[0, 0]] * 5001],
    ):
        invalid_signature = {
            **payload,
            "consent": {
                **payload["consent"],
                "signature": {"strokes": strokes},
            },
        }
        with pytest.raises(ValidationError):
            ParticipantSubmission.model_validate(invalid_signature)
