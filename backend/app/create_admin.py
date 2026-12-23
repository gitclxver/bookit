from getpass import getpass
from pydantic import ValidationError
from sqlalchemy import select
from app.database import SessionLocal
from app.models.entities import Admin
from app.schemas.admin import AdminCreate
from app.security import hash_password
from app.services.records import audit


def main() -> None:
    email = input("Email: ").strip().lower()
    with SessionLocal() as db:
        admin = db.scalar(select(Admin).where(Admin.email == email))
        if admin:
            answer = input("This admin exists. Reset their password and make them a super admin? [y/N] ")
            if answer.strip().lower() != "y":
                return
            name = admin.name
        else:
            name = input("Name: ").strip()

        password = getpass("Password (12 characters or more): ")
        if password != getpass("Repeat password: "):
            raise SystemExit("The passwords do not match.")
        try:
            data = AdminCreate(name=name, email=email, password=password, is_super=True)
        except ValidationError as error:
            raise SystemExit("\n".join(f"{e['loc'][0]}: {e['msg']}" for e in error.errors()))

        if not admin:
            admin = Admin(name=data.name, email=email)
            db.add(admin)
        admin.password_hash = hash_password(data.password)
        admin.is_super = True
        admin.is_active = True
        db.flush()
        audit(db, "system", None, "SUPER_ADMIN_SET", "admin", admin.id)
        db.commit()
    print(f"{email} is ready. Sign in at /admin.")


if __name__ == "__main__":
    main()
