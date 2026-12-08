"""Add email_verified columns and soft-delete flag on payment_methods."""

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0003_email_verify"
down_revision = "0002_wallet_payment_methods"
branch_labels = None
depends_on = None


def _has_column(table: str, column: str) -> bool:
    bind = op.get_bind()
    return column in {c["name"] for c in inspect(bind).get_columns(table)}


def upgrade():
    if not _has_column("providers", "email_verified"):
        op.add_column(
            "providers",
            sa.Column(
                "email_verified",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            ),
        )
    if not _has_column("customers", "email_verified"):
        op.add_column(
            "customers",
            sa.Column(
                "email_verified",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            ),
        )
    if not _has_column("payment_methods", "is_deleted"):
        op.add_column(
            "payment_methods",
            sa.Column(
                "is_deleted",
                sa.Boolean(),
                server_default=sa.false(),
                nullable=False,
            ),
        )


def downgrade():
    if _has_column("payment_methods", "is_deleted"):
        op.drop_column("payment_methods", "is_deleted")
    if _has_column("customers", "email_verified"):
        op.drop_column("customers", "email_verified")
    if _has_column("providers", "email_verified"):
        op.drop_column("providers", "email_verified")