import os
from pathlib import Path
import basedosdados as bd
from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(PROJECT_ROOT / ".env")


def run_query(
    sql_rel_path: str,
    output_rel_path: str | None = None,
    params: dict[str, object] | None = None,
):
    billing_id = os.getenv("GCP_BILLING_PROJECT_ID")
    if not billing_id:
        raise ValueError("Defina GCP_BILLING_PROJECT_ID no arquivo .env")

    query = (PROJECT_ROOT / sql_rel_path).read_text(encoding="utf-8")
    if params:
        query = query.format(**params)
    df = bd.read_sql(query=query, billing_project_id=billing_id)

    if output_rel_path:
        out = PROJECT_ROOT / output_rel_path
        out.parent.mkdir(parents=True, exist_ok=True)
        df.to_parquet(out, index=False)

    return df