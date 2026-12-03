"""Employer attestation of first pay through a one-time link.

Staff create a link for a started placement and send it to the employer the way
they already reach them. The employer answers without an account. The answer is
a second source of evidence beside what the participant says; staff still
confirm first income themselves, because confirmation stays human by design.
"""

import secrets
from datetime import date, timedelta
from decimal import Decimal
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.demand.models import Contact, Organization, Vacancy
from app.modules.demand.service import fail, get_record
from app.modules.iam.actors import AuditActor
from app.modules.iam.dependencies import Database, Principal, require
from app.modules.iam.models import now
from app.modules.iam.security import digest
from app.modules.iam.service import audit
from app.modules.placement.models import FirstIncomeAttestation, Placement
from app.modules.supply.ages import programme_today
from app.modules.supply.models import Participant, Person
from app.modules.supply.service import full_name
from app.modules.work.models import Notification

LINK_DAYS = 30
router = APIRouter(tags=["placement"])
public_router = APIRouter(tags=["employer-attestation"])
IncomeRead = Annotated[Principal, Depends(require("placement:view", "first_income:view"))]
IncomeEdit = Annotated[
    Principal,
    Depends(require("placement:view", "first_income:view", "first_income:edit")),
]


class AttestationAnswer(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    response: Literal["RECEIVED", "NOT_YET", "LEFT"]
    received_date: date | None = None
    approximate_amount: Decimal | None = Field(default=None, ge=0, le=1_000_000, decimal_places=2)
    respondent_name: str = Field(min_length=2, max_length=150)
    comment: str | None = Field(default=None, max_length=500)

    @model_validator(mode="after")
    def received_needs_date(self) -> "AttestationAnswer":
        if self.response == "RECEIVED" and not self.received_date:
            raise ValueError("Give the date of the first pay.")
        if self.response != "RECEIVED":
            self.received_date = None
            self.approximate_amount = None
        return self


def state(row: FirstIncomeAttestation) -> str:
    if row.responded_at:
        return "ANSWERED"
    if row.revoked_at:
        return "REVOKED"
    return "EXPIRED" if row.expires_at <= now() else "OPEN"


def view(row: FirstIncomeAttestation) -> dict[str, Any]:
    return {
        "id": row.id,
        "state": state(row),
        "requested_at": row.requested_at,
        "expires_at": row.expires_at,
        "responded_at": row.responded_at,
        "response": row.response,
        "received_date": row.received_date,
        "approximate_amount": row.approximate_amount,
        "respondent_name": row.respondent_name,
        "comment": row.comment,
    }


def latest(db: Session, placement_id: UUID) -> FirstIncomeAttestation | None:
    return db.scalar(
        select(FirstIncomeAttestation)
        .where(FirstIncomeAttestation.placement_id == placement_id)
        .order_by(FirstIncomeAttestation.requested_at.desc())
        .limit(1)
    )


def _open(db: Session, placement_id: UUID) -> list[FirstIncomeAttestation]:
    return list(
        db.scalars(
            select(FirstIncomeAttestation)
            .where(
                FirstIncomeAttestation.placement_id == placement_id,
                FirstIncomeAttestation.responded_at.is_(None),
                FirstIncomeAttestation.revoked_at.is_(None),
            )
            .with_for_update()
        )
    )


def _contact(db: Session, organization_id: UUID) -> dict[str, Any] | None:
    contact = db.scalar(
        select(Contact)
        .where(
            Contact.organization_id == organization_id,
            Contact.archived_at.is_(None),
            Contact.is_active.is_(True),
        )
        .order_by(Contact.is_primary.desc(), Contact.created_at)
        .limit(1)
    )
    if not contact:
        return None
    return {"name": contact.full_name, "email": contact.email, "phone": contact.phone_raw}


@router.get("/placements/{identifier}/first-income/attestation")
def current(identifier: UUID, db: Database, actor: IncomeRead) -> dict[str, Any]:
    get_record(db, Placement, identifier)
    row = latest(db, identifier)
    return {"attestation": view(row) if row else None}


@router.post("/placements/{identifier}/first-income/attestation", status_code=201)
def create(identifier: UUID, db: Database, actor: IncomeEdit, request: Request) -> dict[str, Any]:
    placement = db.scalar(
        select(Placement)
        .where(Placement.id == identifier, Placement.archived_at.is_(None))
        .with_for_update()
    )
    if not placement:
        fail("NOT_FOUND", "Placement not found.", 404)
    assert placement
    if placement.status != "AWAITING_FIRST_INCOME":
        fail(
            "ATTESTATION_NOT_AVAILABLE",
            "Ask the employer only after the start is confirmed and before first income is.",
            422,
        )
    # One live link per placement: a new link replaces any unanswered one.
    for previous in _open(db, identifier):
        previous.revoked_at = now()
    token = secrets.token_urlsafe(32)
    row = FirstIncomeAttestation(
        placement_id=identifier,
        token_hash=digest(token),
        requested_by=actor.user.id,
        expires_at=now() + timedelta(days=LINK_DAYS),
    )
    db.add(row)
    db.flush()
    audit(
        db,
        "first_income.attestation_requested",
        actor.audit_actor,
        "placement",
        identifier,
        request,
        changes={"attestation_id": str(row.id)},
    )
    db.commit()
    contact = (
        _contact(db, placement.organization_id)
        if "organization_contact:view" in actor.permissions
        else None
    )
    # The token is shown once, here, and never stored or logged in plain form.
    return {"token": token, "attestation": view(row), "contact": contact}


@router.post("/placements/{identifier}/first-income/attestation/revoke")
def revoke(identifier: UUID, db: Database, actor: IncomeEdit, request: Request) -> dict[str, Any]:
    get_record(db, Placement, identifier)
    rows = _open(db, identifier)
    for row in rows:
        row.revoked_at = now()
    if rows:
        audit(
            db,
            "first_income.attestation_revoked",
            actor.audit_actor,
            "placement",
            identifier,
            request,
        )
    db.commit()
    newest = latest(db, identifier)
    return {"attestation": view(newest) if newest else None}


def _by_token(db: Session, token: str, *, lock: bool = False) -> FirstIncomeAttestation:
    query = select(FirstIncomeAttestation).where(FirstIncomeAttestation.token_hash == digest(token))
    row = db.scalar(query.with_for_update() if lock else query)
    if not row or row.revoked_at or (not row.responded_at and row.expires_at <= now()):
        fail("LINK_NOT_VALID", "This link has expired or is no longer valid.", 404)
    assert row
    return row


def _short_name(person: Person | None) -> str:
    if not person:
        return "the new employee"
    # Employers already know the person; show no more than needed to recognise them.
    return f"{person.first_name} {person.surname[:1]}." if person.surname else person.first_name


@public_router.get("/employer-attestations/{token}")
def public_view(token: str, db: Database, response: Response) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    row = _by_token(db, token)
    placement = db.get(Placement, row.placement_id)
    assert placement
    participant = db.get(Participant, placement.participant_id)
    person = db.get(Person, participant.person_id) if participant else None
    organization = db.get(Organization, placement.organization_id)
    vacancy = db.get(Vacancy, placement.vacancy_id)
    return {
        "answered": row.responded_at is not None,
        "employee": _short_name(person),
        "employer": organization.name if organization else None,
        "role": placement.job_role or (vacancy.title if vacancy else None),
        "start_date": placement.actual_start_date,
        "expires_at": row.expires_at,
    }


@public_router.post("/employer-attestations/{token}")
def public_answer(
    token: str, values: AttestationAnswer, db: Database, request: Request, response: Response
) -> dict[str, Any]:
    response.headers["Cache-Control"] = "no-store"
    row = _by_token(db, token, lock=True)
    if row.responded_at:
        fail("ALREADY_ANSWERED", "Thank you, this has already been answered.", 409)
    placement = db.get(Placement, row.placement_id)
    assert placement
    if values.received_date and (
        (placement.actual_start_date and values.received_date < placement.actual_start_date)
        or values.received_date > programme_today()
    ):
        fail("INVALID_DATE", "The pay date must be between the start date and today.", 422)
    row.responded_at = now()
    row.response = values.response
    row.received_date = values.received_date
    row.approximate_amount = values.approximate_amount
    row.respondent_name = values.respondent_name
    row.comment = values.comment or None
    audit(
        db,
        "first_income.attestation_answered",
        AuditActor("EMPLOYER", str(placement.organization_id)),
        "placement",
        placement.id,
        request,
        changes={"attestation_id": str(row.id), "response": values.response},
    )
    recipient = placement.owner_id or row.requested_by
    participant = db.get(Participant, placement.participant_id)
    person = db.get(Person, participant.person_id) if participant else None
    name = full_name(person) if person else "A participant"
    summary = {
        "RECEIVED": f"says first pay was received on {values.received_date:%d %b %Y}"
        if values.received_date
        else "says first pay was received",
        "NOT_YET": "says first pay has not happened yet",
        "LEFT": "says the participant has left",
    }[values.response]
    db.add(
        Notification(
            recipient_user_id=recipient,
            kind="SYSTEM",
            title=f"Employer answered: {name}"[:200],
            body=f"{values.respondent_name} {summary}. Review it before confirming first income.",
            entity_type="PLACEMENT",
            entity_id=placement.id,
        )
    )
    db.commit()
    return {"answered": True}
