"""One-time employer links that attest to a participant's first pay."""

import re

import sqlalchemy as sa
from alembic import op

revision = "0045_first_income_attestations"
down_revision = "0044_saved_views"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "first_income_attestations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("placement_id", sa.Uuid(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("requested_by", sa.Uuid(), nullable=False),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("responded_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("response", sa.String(length=20), nullable=True),
        sa.Column("received_date", sa.Date(), nullable=True),
        sa.Column("approximate_amount", sa.Numeric(14, 2), nullable=True),
        sa.Column("respondent_name", sa.String(length=150), nullable=True),
        sa.Column("comment", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "response IS NULL OR response IN ('RECEIVED','NOT_YET','LEFT')",
            name="ck_attestation_response",
        ),
        sa.CheckConstraint(
            "(response IS NULL) = (responded_at IS NULL)", name="ck_attestation_answered"
        ),
        sa.ForeignKeyConstraint(["placement_id"], ["placements.id"]),
        sa.ForeignKeyConstraint(["requested_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("token_hash"),
    )
    op.create_index(
        "ix_first_income_attestations_placement_id",
        "first_income_attestations",
        ["placement_id"],
    )


def downgrade() -> None:
    schema = op.get_bind().execute(sa.text("SELECT current_schema()")).scalar_one()
    if not re.fullmatch(r"happy_test_[0-9a-f]{32}", schema):
        raise RuntimeError("Use a forward migration; employer attestations are evidence.")
    op.drop_index("ix_first_income_attestations_placement_id", "first_income_attestations")
    op.drop_table("first_income_attestations")
