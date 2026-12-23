"""Cash at checkout and booking time steps."""

from alembic import op
import sqlalchemy as sa

revision = "012_cash_checkout"
down_revision = "011_awaiting_verification"
branch_labels = None
depends_on = None

METHODS = "'EFT', 'DIRECT_DEPOSIT', 'EWALLET', 'EASYWALLET', 'MOBILE_WALLET'"


def upgrade() -> None:
    op.drop_constraint("ck_payment_method_type", "payment_methods", type_="check")
    op.create_check_constraint("ck_payment_method_type", "payment_methods", f"method_type IN ({METHODS}, 'CASH')")
    op.add_column("bookings", sa.Column("pay_in_cash", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("services", sa.Column("duration_step_minutes", sa.Integer(), nullable=False, server_default="30"))


def downgrade() -> None:
    op.drop_column("services", "duration_step_minutes")
    op.drop_column("bookings", "pay_in_cash")
    op.execute("DELETE FROM payment_methods WHERE method_type = 'CASH'")
    op.drop_constraint("ck_payment_method_type", "payment_methods", type_="check")
    op.create_check_constraint("ck_payment_method_type", "payment_methods", f"method_type IN ({METHODS})")
