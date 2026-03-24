from datetime import datetime, timedelta, timezone
from secrets import token_urlsafe
from uuid import UUID

from fastapi import Depends, Header, HTTPException, status

from app.config import settings
from app.db import get_conn


def create_session(user_id: UUID, conn) -> dict:
    token = token_urlsafe(32)
    expires_at = datetime.now(tz=timezone.utc) + timedelta(hours=settings.session_ttl_hours)
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO auth_sessions (user_id, token, expires_at)
            VALUES (%s, %s, %s)
            RETURNING token, expires_at
            """,
            (str(user_id), token, expires_at),
        )
        row = cur.fetchone()
    conn.commit()
    return row


def get_current_user(authorization: str = Header(default=""), conn=Depends(get_conn)) -> dict:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token ausente")

    token = authorization.removeprefix("Bearer ").strip()
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT u.id, u.email, u.full_name, u.is_platform_admin
            FROM auth_sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = %s AND s.expires_at > NOW() AND u.is_active = TRUE
            """,
            (token,),
        )
        user = cur.fetchone()

    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token invalido")
    return user


def require_membership(tenant_id: str, user_id: str, conn) -> str:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT role
            FROM memberships
            WHERE tenant_id = %s AND user_id = %s
            """,
            (tenant_id, user_id),
        )
        membership = cur.fetchone()
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sem acesso ao tenant")
    return membership["role"]


ACTION_ROLES: dict[str, set[str]] = {
    "cash_transactions:create": {"owner", "manager"},
    "cash_transactions:list": {"owner", "manager", "analyst", "support"},
    "receivables:create": {"owner", "manager"},
    "receivables:list": {"owner", "manager", "analyst", "support"},
    "receivables:update": {"owner", "manager"},
    "payables:create": {"owner", "manager"},
    "payables:list": {"owner", "manager", "analyst", "support"},
    "payables:update": {"owner", "manager"},
    "forecasts:create": {"owner", "manager"},
    "forecasts:list": {"owner", "manager", "analyst", "support"},
    "forecasts:read": {"owner", "manager", "analyst", "support"},
    "forecasts:delete": {"owner", "manager"},
    "bank_reconciliation:create": {"owner", "manager"},
    "bank_reconciliation:list": {"owner", "manager", "analyst", "support"},
    "bank_reconciliation:match": {"owner", "manager"},
    "bank_reconciliation:dismiss": {"owner", "manager"},
    "webhook_failures:list": {"owner", "manager", "analyst", "support"},
    "tickets:create": {"owner", "manager", "analyst", "support"},
    "tickets:list": {"owner", "manager", "analyst", "support"},
    "documents:create": {"owner", "manager", "analyst", "support"},
    "documents:list": {"owner", "manager", "analyst", "support"},
    "memberships:manage": {"owner"},
    "llm_providers:manage": {"owner", "manager"},
    # Agentes / tarefas / Paperclip: alinhado a playbooks:use — analistas e suporte operam o fluxo no dia a dia.
    "agents:manage": {"owner", "manager", "analyst", "support"},
    "playbooks:manage": {"owner", "manager"},
    "playbooks:use": {"owner", "manager", "analyst", "support"},
}


def require_tenant_action(tenant_id: str, user_id: str, action: str, conn) -> str:
    role = require_membership(tenant_id=tenant_id, user_id=user_id, conn=conn)
    allowed = ACTION_ROLES.get(action, set())
    if allowed and role not in allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sem permissao para esta acao")
    return role


def require_platform_admin(current_user: dict) -> None:
    if not bool(current_user.get("is_platform_admin")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Acesso apenas admin da plataforma")
