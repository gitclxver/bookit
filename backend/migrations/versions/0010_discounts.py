"""Group and multi-session discounts, and bookings made of several sessions."""

from alembic import op
import sqlalchemy as sa

revision = "010_discounts"
down_revision = "009_cash_payments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "discounts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("provider_id", sa.Integer(), sa.ForeignKey("providers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("service_id", sa.Integer(), sa.ForeignKey("services.id", ondelete="CASCADE"), nullable=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("min_quantity", sa.Integer(), nullable=False),
        sa.Column("max_quantity", sa.Integer(), nullable=False),
        sa.Column("percent", sa.Integer(), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.CheckConstraint("kind IN ('GROUP', 'SESSIONS')", name="ck_discount_kind"),
        sa.CheckConstraint("percent BETWEEN 1 AND 90", name="ck_discount_percent"),
        sa.CheckConstraint("min_quantity >= 2 AND max_quantity >= min_quantity", name="ck_discount_quantity"),
    )
    op.create_index("ix_discounts_provider_id", "discounts", ["provider_id"])
    op.add_column("bookings", sa.Column("people", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("bookings", sa.Column("discount_name", sa.String(80), nullable=True))
    op.add_column("bookings", sa.Column("discount_amount", sa.Numeric(12, 2), nullable=False, server_default="0"))
    op.add_column("bookings", sa.Column("series_id", sa.Integer(), nullable=True))
    op.create_foreign_key("fk_bookings_series_id", "bookings", "bookings", ["series_id"], ["id"])
    op.create_index("ix_bookings_series_id", "bookings", ["series_id"])
    op.add_column("bookings", sa.Column("session_number", sa.Integer(), nullable=False, server_default="1"))
    op.add_column("bookings", sa.Column("session_count", sa.Integer(), nullable=False, server_default="1"))


def downgrade() -> None:
    op.drop_column("bookings", "session_count")
    op.drop_column("bookings", "session_number")
    op.drop_index("ix_bookings_series_id", "bookings")
    op.drop_constraint("fk_bookings_series_id", "bookings", type_="foreignkey")
    op.drop_column("bookings", "series_id")
    op.drop_column("bookings", "discount_amount")
    op.drop_column("bookings", "discount_name")
    op.drop_column("bookings", "people")
    op.drop_table("discounts")
