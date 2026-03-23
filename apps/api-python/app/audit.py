import json


def write_audit_log(
    conn,
    *,
    tenant_id: str | None,
    actor_user_id: str | None,
    action: str,
    resource_type: str,
    resource_id: str,
    details: dict | None = None,
) -> None:
    payload = details or {}
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO audit_logs (tenant_id, actor_user_id, action, resource_type, resource_id, details)
            VALUES (%s, %s, %s, %s, %s, %s::jsonb)
            """,
            (
                tenant_id,
                actor_user_id,
                action,
                resource_type,
                resource_id,
                json.dumps(payload),
            ),
        )
