import json
from app.models.entities import AuditLog, Notification


def audit(db, actor_type, actor_id, action, entity_type, entity_id=None, details=None):
    db.add(AuditLog(actor_type=actor_type, actor_id=actor_id, action=action, entity_type=entity_type,
                    entity_id=str(entity_id) if entity_id is not None else None,
                    details=json.dumps(details, default=str) if details is not None else None))


def notify(db, recipient_type, recipient_id, title, message, notification_type="GENERAL"):
    db.add(Notification(recipient_type=recipient_type, recipient_id=recipient_id, title=title,
                        message=message, notification_type=notification_type))
