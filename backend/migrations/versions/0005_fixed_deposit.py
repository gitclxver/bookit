from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision = "005_fixed_deposits"
down_revision = "004_booking_rules"
branch_labels = None
depends_on = None


def upgrade() -> None:

    op.add_column(
        "booking_rules",
        sa.Column(
            "deposit_type",
            sa.String(length=10),
            nullable=False,
            server_default="PERCENT",
        ),
    )

    op.add_column(
        "booking_rules",
        sa.Column("deposit_amount", sa.Numeric(12, 2), nullable=True),
    )

    op.create_check_constraint(
        "ck_rules_deposit_type",
        "booking_rules",
        "deposit_type IN ('PERCENT', 'FIXED')",
    )
    op.create_check_constraint(
        "ck_rules_deposit_amount_positive",
        "booking_rules",
        "deposit_amount IS NULL OR deposit_amount >= 0",
    )
    op.create_check_constraint(
        "ck_rules_deposit_consistent",
        "booking_rules",
        "(deposit_type = 'PERCENT' AND deposit_percent IS NOT NULL) OR "
        "(deposit_type = 'FIXED'   AND deposit_amount IS NOT NULL)",
    )

    op.alter_column("booking_rules", "deposit_type", server_default=None)


def downgrade() -> None:
    op.drop_constraint("ck_rules_deposit_consistent", "booking_rules", type_="check")
    op.drop_constraint("ck_rules_deposit_amount_positive", "booking_rules", type_="check")
    op.drop_constraint("ck_rules_deposit_type", "booking_rules", type_="check")

    op.drop_column("booking_rules", "deposit_amount")
    op.drop_column("booking_rules", "deposit_type")