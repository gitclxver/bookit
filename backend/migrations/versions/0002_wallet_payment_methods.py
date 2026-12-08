"""Add phone_number and mobile wallet types to payment_methods."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0002_wallet_payment_methods"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in {c["name"] for c in inspect(bind).get_columns(table)}


def upgrade() -> None:
    if not _has_column("payment_methods", "phone_number"):
        op.add_column(
            "payment_methods",
            sa.Column("phone_number", sa.String(length=40), nullable=True),
        )


def downgrade() -> None:
    if _has_column("payment_methods", "phone_number"):
        op.drop_column("payment_methods", "phone_number")