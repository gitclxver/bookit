from alembic import op
import sqlalchemy as sa


revision = '004_booking_rules'
down_revision = '0003_email_verify'
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.drop_constraint(
        "booking_rules_provider_id_key", "booking_rules", type_="unique"
    )

    op.add_column(
        "booking_rules",
        sa.Column("service_id", sa.Integer(), nullable=True),
    )
    op.create_foreign_key(
        "fk_booking_rules_service_id",
        "booking_rules",
        "services",
        ["service_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_booking_rules_service_id", "booking_rules", ["service_id"]
    )

    op.create_unique_constraint(
        "uq_rules_provider_service",
        "booking_rules",
        ["provider_id", "service_id"],
    )
    op.create_unique_constraint(
        "uq_rules_service",
        "booking_rules",
        ["service_id"],
    )

    op.execute(
        """
        CREATE UNIQUE INDEX uq_rules_one_default_per_provider
        ON booking_rules (provider_id)
        WHERE service_id IS NULL
        """
    )


def downgrade() -> None:
    
    op.execute("DROP INDEX IF EXISTS uq_rules_one_default_per_provider")
    op.drop_constraint("uq_rules_service", "booking_rules", type_="unique")
    op.drop_constraint("uq_rules_provider_service", "booking_rules", type_="unique")
    op.drop_index("ix_booking_rules_service_id", table_name="booking_rules")
    op.drop_constraint("fk_booking_rules_service_id", "booking_rules", type_="foreignkey")
    op.drop_column("booking_rules", "service_id")

    op.create_unique_constraint(
        "booking_rules_provider_id_key", "booking_rules", ["provider_id"]
    )