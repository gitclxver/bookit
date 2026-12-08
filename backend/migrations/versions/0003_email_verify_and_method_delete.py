"""Add email_verified columns and soft-delete flag on payment_methods."""

from alembic import op
import sqlalchemy as sa

revision = "0003_email_verify_and_method_delete"
down_revision = "0002_wallet_payment_methods"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "providers",
        sa.Column("email_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "customers",
        sa.Column("email_verified", sa.Boolean(), server_default=sa.false(), nullable=False),
    )
    op.add_column(
        "payment_methods",
        sa.Column("is_deleted", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade():
    op.drop_column("payment_methods", "is_deleted")
    op.drop_column("customers", "email_verified")
    op.drop_column("providers", "email_verified")
