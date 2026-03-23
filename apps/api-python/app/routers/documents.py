from fastapi import APIRouter, Depends

from app.audit import write_audit_log
from app.auth import get_current_user, require_tenant_action
from app.db import get_conn
from app.schemas import (
    DocumentChunkResponse,
    DocumentCreateRequest,
    DocumentResponse,
    EmbeddingMetadataResponse,
    IngestionJobResponse,
    RetrievalChunkResponse,
)

router = APIRouter(tags=["documents"])


@router.post("/v1/tenants/{tenant_id}/documents", response_model=DocumentResponse)
def create_document(
    tenant_id: str,
    payload: DocumentCreateRequest,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> DocumentResponse:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:create",
        conn=conn,
    )

    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO documents (tenant_id, created_by_user_id, micro_area, file_name, storage_key)
            VALUES (%s, %s, %s, %s, %s)
            RETURNING id, tenant_id, created_by_user_id, micro_area, file_name, storage_key, status, created_at
            """,
            (tenant_id, str(current_user["id"]), payload.micro_area, payload.file_name, payload.storage_key),
        )
        document = cur.fetchone()
        cur.execute(
            """
            INSERT INTO ingestion_jobs (tenant_id, document_id, status)
            VALUES (%s, %s, 'pending')
            """,
            (tenant_id, str(document["id"])),
        )
        write_audit_log(
            conn,
            tenant_id=tenant_id,
            actor_user_id=str(current_user["id"]),
            action="document.created",
            resource_type="document",
            resource_id=str(document["id"]),
            details={"file_name": payload.file_name, "micro_area": payload.micro_area},
        )
    conn.commit()
    return DocumentResponse(**document)


@router.get("/v1/tenants/{tenant_id}/documents", response_model=list[DocumentResponse])
def list_documents(tenant_id: str, current_user=Depends(get_current_user), conn=Depends(get_conn)) -> list[DocumentResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, created_by_user_id, micro_area, file_name, storage_key, status, created_at
            FROM documents
            WHERE tenant_id = %s
            ORDER BY created_at DESC
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [DocumentResponse(**row) for row in rows]


@router.get("/v1/tenants/{tenant_id}/ingestion-jobs", response_model=list[IngestionJobResponse])
def list_ingestion_jobs(
    tenant_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[IngestionJobResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, document_id, status, error_message, created_at, updated_at
            FROM ingestion_jobs
            WHERE tenant_id = %s
            ORDER BY created_at DESC
            """,
            (tenant_id,),
        )
        rows = cur.fetchall()
    return [IngestionJobResponse(**row) for row in rows]


@router.get("/v1/tenants/{tenant_id}/documents/{document_id}/chunks", response_model=list[DocumentChunkResponse])
def list_document_chunks(
    tenant_id: str,
    document_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[DocumentChunkResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, document_id, chunk_index, content, created_at
            FROM document_chunks
            WHERE tenant_id = %s AND document_id = %s
            ORDER BY chunk_index ASC
            """,
            (tenant_id, document_id),
        )
        rows = cur.fetchall()
    return [DocumentChunkResponse(**row) for row in rows]


@router.get(
    "/v1/tenants/{tenant_id}/documents/{document_id}/embeddings-metadata",
    response_model=list[EmbeddingMetadataResponse],
)
def list_embeddings_metadata(
    tenant_id: str,
    document_id: str,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[EmbeddingMetadataResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT id, tenant_id, document_id, chunk_id, provider, model, dimensions, created_at
            FROM embeddings_metadata
            WHERE tenant_id = %s AND document_id = %s
            ORDER BY created_at ASC
            """,
            (tenant_id, document_id),
        )
        rows = cur.fetchall()
    return [EmbeddingMetadataResponse(**row) for row in rows]


@router.get("/v1/tenants/{tenant_id}/rag/retrieve", response_model=list[RetrievalChunkResponse])
def retrieve_context(
    tenant_id: str,
    query: str,
    micro_area: str | None = None,
    limit: int = 5,
    current_user=Depends(get_current_user),
    conn=Depends(get_conn),
) -> list[RetrievalChunkResponse]:
    require_tenant_action(
        tenant_id=tenant_id,
        user_id=str(current_user["id"]),
        action="documents:list",
        conn=conn,
    )
    safe_limit = min(max(limit, 1), 20)

    sql = """
        SELECT
          c.id AS chunk_id,
          c.document_id,
          d.file_name,
          d.micro_area,
          c.chunk_index,
          c.content
        FROM document_chunks c
        JOIN documents d ON d.id = c.document_id
        WHERE c.tenant_id = %s
          AND c.content ILIKE %s
    """
    params: list = [tenant_id, f"%{query}%"]
    if micro_area:
        sql += " AND d.micro_area = %s"
        params.append(micro_area)
    sql += " ORDER BY c.created_at DESC LIMIT %s"
    params.append(safe_limit)

    with conn.cursor() as cur:
        cur.execute(sql, tuple(params))
        rows = cur.fetchall()
    return [RetrievalChunkResponse(**row) for row in rows]
