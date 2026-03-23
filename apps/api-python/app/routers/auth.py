from fastapi import APIRouter, Depends, HTTPException, status
from psycopg.errors import UndefinedTable, UniqueViolation

from app.auth import create_session
from app.db import get_conn
from app.password_utils import hash_password, verify_password
from app.schemas import (
    BootstrapPlatformRequest,
    LoginRequest,
    LoginResponse,
    RegisterRequest,
    RegisterResponse,
)

router = APIRouter(prefix="/v1/auth", tags=["auth"])


def _normalize_email(value: str) -> str:
    return value.strip().lower()


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, conn=Depends(get_conn)) -> LoginResponse:
    email = _normalize_email(str(payload.email))
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, password_hash, is_active
            FROM users
            WHERE lower(email) = %s
            """,
            (email,),
        )
        user = cur.fetchone()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciais invalidas")
    if not bool(user.get("is_active", True)):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Conta desativada")
    ph = user.get("password_hash")
    if not ph or not verify_password(payload.password, ph):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Credenciais invalidas")
    session = create_session(user["id"], conn)
    return LoginResponse(
        access_token=session["token"],
        user_id=user["id"],
        expires_at=session["expires_at"],
    )


@router.post("/register", response_model=RegisterResponse)
def register(payload: RegisterRequest, conn=Depends(get_conn)) -> RegisterResponse:
    email = _normalize_email(str(payload.email))
    pw_hash = hash_password(payload.password)
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT id, password_hash FROM users WHERE lower(email) = %s",
                (email,),
            )
            existing = cur.fetchone()
            if existing and existing.get("password_hash"):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Este e-mail ja esta registado. Use o login.",
                )

            cur.execute(
                """
                INSERT INTO registration_requests (email, full_name, password_hash, status)
                VALUES (%s, %s, %s, 'pending')
                RETURNING id
                """,
                (email, payload.full_name.strip(), pw_hash),
            )
        conn.commit()
    except UniqueViolation as e:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ja existe um pedido pendente ou conflito para este e-mail.",
        ) from e
    except UndefinedTable:
        conn.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Migração 008 (registration_requests) não aplicada. Execute apply-all-migrations.",
        ) from None

    return RegisterResponse(
        status="pending",
        message="Pedido enviado. Um administrador da plataforma irá analisar o seu cadastro.",
    )


@router.post("/bootstrap-platform", response_model=LoginResponse)
def bootstrap_platform(payload: BootstrapPlatformRequest, conn=Depends(get_conn)) -> LoginResponse:
    """
    Cria o primeiro utilizador como admin global (base vazia).
    Desativar / proteger em produção via gateway ou feature flag se necessário.
    """
    email = _normalize_email(str(payload.email))
    pw_hash = hash_password(payload.password)
    with conn.cursor() as cur:
        cur.execute("SELECT COUNT(*) AS c FROM users")
        count = int(cur.fetchone()["c"])
        if count > 0:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bootstrap apenas quando não existem utilizadores.",
            )
        cur.execute(
            """
            INSERT INTO users (email, full_name, password_hash, is_active, is_platform_admin)
            VALUES (%s, %s, %s, TRUE, TRUE)
            RETURNING id
            """,
            (email, payload.full_name.strip(), pw_hash),
        )
        uid = cur.fetchone()["id"]
    conn.commit()
    session = create_session(uid, conn)
    return LoginResponse(
        access_token=session["token"],
        user_id=uid,
        expires_at=session["expires_at"],
    )
