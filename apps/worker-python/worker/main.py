import os
import time

import psycopg
from psycopg.errors import UndefinedTable
from psycopg.rows import dict_row

from worker.outbox_redis import publish_domain_outbox_event
from worker.outbox_webhook import deliver_domain_outbox_webhook

POSTGRES_DSN = os.getenv("FLUXO_POSTGRES_DSN", "postgresql://fluxoai:fluxoai@localhost:5432/fluxoai")


def process_domain_outbox_events(conn, max_batch: int = 25) -> int:
    """
    Consome fila Postgres `domain_outbox` (Fase D). Log + processed_at; opcional Pub/Sub Redis.
    """
    processed = 0
    for _ in range(max_batch):
        try:
            with conn.cursor(row_factory=dict_row) as cur:
                cur.execute(
                    """
                    SELECT id, tenant_id, event_type, resource_type, resource_id, payload
                    FROM domain_outbox
                    WHERE processed_at IS NULL
                    ORDER BY created_at ASC
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                    """
                )
                row = cur.fetchone()
                if row is None:
                    conn.rollback()
                    break
                print(
                    f"[domain_outbox] {row['event_type']} tenant={row['tenant_id']} "
                    f"{row['resource_type']}={row['resource_id']}"
                )
                cur.execute(
                    """
                    UPDATE domain_outbox
                    SET processed_at = NOW(), process_attempts = process_attempts + 1
                    WHERE id = %s
                    """,
                    (row["id"],),
                )
            conn.commit()
            row_dict = dict(row)
            publish_domain_outbox_event(row_dict)
            deliver_domain_outbox_webhook(row_dict)
            processed += 1
        except UndefinedTable:
            conn.rollback()
            break
        except Exception as exc:  # noqa: BLE001
            print(f"[domain_outbox] erro: {exc}")
            conn.rollback()
            break
    return processed


def process_pending_job(conn) -> None:
    with conn.cursor(row_factory=dict_row) as cur:
        cur.execute(
            """
            SELECT id, tenant_id, document_id
            FROM ingestion_jobs
            WHERE status = 'pending'
            ORDER BY created_at ASC
            LIMIT 1
            """
        )
        job = cur.fetchone()
        if not job:
            return

        cur.execute(
            "UPDATE ingestion_jobs SET status = 'processing', updated_at = NOW() WHERE id = %s",
            (job["id"],),
        )
        cur.execute(
            "UPDATE documents SET status = 'processing' WHERE id = %s",
            (job["document_id"],),
        )
        conn.commit()

    # Simula processamento de ingestao/chunking
    time.sleep(2)

    with conn.cursor(row_factory=dict_row) as cur:
        # Simulacao de chunking inicial para viabilizar retrieval.
        chunks = [
            "Resumo financeiro extraido do documento. Bloco 1.",
            "Indicadores e classificacao por microarea. Bloco 2.",
        ]
        chunk_ids: list[str] = []
        for index, content in enumerate(chunks):
            cur.execute(
                """
                INSERT INTO document_chunks (tenant_id, document_id, chunk_index, content)
                VALUES (%s, %s, %s, %s)
                ON CONFLICT (document_id, chunk_index)
                DO UPDATE SET content = EXCLUDED.content
                RETURNING id
                """,
                (job["tenant_id"], job["document_id"], index, content),
            )
            chunk_row = cur.fetchone()
            chunk_ids.append(str(chunk_row["id"]))

        for chunk_id in chunk_ids:
            cur.execute(
                """
                INSERT INTO embeddings_metadata (tenant_id, document_id, chunk_id, provider, model, dimensions)
                VALUES (%s, %s, %s, %s, %s, %s)
                """,
                (job["tenant_id"], job["document_id"], chunk_id, "mock-provider", "mock-embed-v1", 1536),
            )

        cur.execute(
            "UPDATE ingestion_jobs SET status = 'completed', updated_at = NOW() WHERE id = %s",
            (job["id"],),
        )
        cur.execute(
            "UPDATE documents SET status = 'ready' WHERE id = %s",
            (job["document_id"],),
        )
        cur.execute(
            """
            INSERT INTO audit_logs (tenant_id, actor_user_id, action, resource_type, resource_id, details)
            VALUES (%s, NULL, %s, %s, %s, %s::jsonb)
            """,
            (
                job["tenant_id"],
                "ingestion_job.completed",
                "ingestion_job",
                str(job["id"]),
                '{"source":"worker","chunks_created":2}',
            ),
        )
        conn.commit()
    print(f"Ingestion job concluido: {job['id']}")


def run() -> None:
    print("Fluxo Worker iniciado (ingestion_jobs + domain_outbox).")
    with psycopg.connect(POSTGRES_DSN) as conn:
        while True:
            n = process_domain_outbox_events(conn)
            if n:
                print(f"Outbox: {n} evento(s) processado(s).")
            process_pending_job(conn)
            time.sleep(2)


if __name__ == "__main__":
    run()
