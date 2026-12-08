"""Add phone_number and mobile wallet types to payment_methods."""

from alembic import op
import sqlalchemy as sa

revision = "0002_wallet_payment_methods"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("payment_methods", sa.Column("phone_number", sa.String(length=40), nullable=True))
    op.drop_constraint("ck_payment_method_type", "payment_methods", type_="check")
    op.create_check_constraint(
        "ck_payment_method_type",
        "payment_methods",
        "method_type IN ('EFT', 'DIRECT_DEPOSIT', 'EWALLET', 'EASYWALLET', 'MOBILE_WALLET')",
    )


def downgrade():
    op.drop_constraint("ck_payment_method_type", "payment_methods", type_="check")
    op.create_check_constraint(
        "ck_payment_method_type",
        "payment_methods",
        "method_type IN ('EFT', 'DIRECT_DEPOSIT')",
    )
    op.drop_column("payment_methods", "phone_number")
