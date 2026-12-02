import asyncio
import io
import logging
import os

import aiohttp
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sqlalchemy import create_engine

from scripts.ai_agent import AIAgent
from scripts.data_cleaning import DataCleaning

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("backend")

app = FastAPI()

# Lets the React frontend (Vite dev server) call this API from the browser.
# Add more origins with FRONTEND_ORIGINS="http://localhost:5173,https://your-site.com" in .env
_origins = os.getenv("FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)

# The AI agent is an advisor. The cleaner does the real work and asks the agent for advice.
ai_agent = AIAgent()
cleaner = DataCleaning()


# ----------------------- Helpers (shared by all endpoints) -----------------------------

def to_records(df: pd.DataFrame):
    """DataFrame -> list of dicts that is safe to send as JSON.
    NaN / NaT / inf can't be sent as JSON, so they become None (null)."""
    safe = df.replace([np.inf, -np.inf], np.nan)
    mask = safe.notna()
    return safe.astype(object).where(mask, None).to_dict(orient="records")


def read_upload(filename: str, contents: bytes) -> pd.DataFrame:
    """Reads an uploaded CSV or Excel file. Raises a 400 error if it can't be read."""
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if extension not in ("csv", "xlsx"):
        raise HTTPException(status_code=400, detail="Unsupported file format. Use CSV or Excel (.xlsx).")

    try:
        if extension == "csv":
            try:
                return pd.read_csv(io.BytesIO(contents))
            except UnicodeDecodeError:
                # Many Excel-exported CSVs are not UTF-8
                return pd.read_csv(io.BytesIO(contents), encoding="latin-1")
        return pd.read_excel(io.BytesIO(contents))
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Could not read the file: {e}")


def json_to_dataframe(data) -> pd.DataFrame:
    """Turns API JSON into a DataFrame."""
    # Nested JSON, e.g. {'products': [...]} -> take the first list we find
    if isinstance(data, dict):
        for value in data.values():
            if isinstance(value, list):
                data = value
                break
        else:
            data = [data]  # a single record like {'id': 1, 'name': 'x'}

    df = pd.DataFrame(data)
    if df.empty:
        raise HTTPException(status_code=400, detail="The API returned no records.")

    # Lists/dicts inside cells break pandas (unhashable type), so turn them into text
    for col in df.columns:
        if df[col].apply(lambda x: isinstance(x, (list, dict))).any():
            df[col] = df[col].astype(str)
    return df


def run_pipeline(df: pd.DataFrame):
    """Rules + AI advice. Never raises because of the AI: if it fails, you get a warning and
    the rule-based result. Returns a CleaningResult(df, log, warnings)."""
    result = cleaner.clean(df, advisor=ai_agent)
    for warning in result.warnings:
        logger.warning(warning)
    return result


def cleaned_payload(result) -> dict:
    return {
        "cleaned_data": to_records(result.df),
        "change_log": result.log,      # what was changed and why
        "warnings": result.warnings,   # technical details (the frontend does not show these)
        "notices": result.notices,     # plain-language messages that are OK to show to users
    }


# ----------------------- Health check (the frontend shows this in its header) -----------------------------

@app.get("/health")
async def health():
    return {"status": "ok", "ai_configured": bool(os.getenv("GOOGLE_API_KEY"))}


# ----------------------- CSV / Excel Cleaning Endpoint -----------------------------

@app.post("/clean-data")
async def clean_data(file: UploadFile = File(...)):
    """Receives file from UI, cleans it using rules + AI advice, and returns cleaned JSON."""
    try:
        contents = await file.read()
        df = read_upload(file.filename or "", contents)

        # run_in_threadpool: cleaning can be slow (AI calls), so run it off the main loop
        # so the server can still answer other requests while it works.
        result = await run_in_threadpool(run_pipeline, df)
        return {"raw_data": to_records(df), **cleaned_payload(result)}

    except HTTPException:
        raise  # keep our 400 errors as 400 (don't turn them into 500)
    except Exception as e:
        logger.exception("clean-data failed")
        raise HTTPException(status_code=500, detail=f"Error processing file: {e}")


# ----------------------- Database Query Cleaning Endpoint -----------------------------

class DBQuery(BaseModel):
    db_url: str
    query: str


def load_from_db(db_url: str, query: str) -> pd.DataFrame:
    engine = create_engine(db_url)
    try:
        return pd.read_sql(query, engine)
    finally:
        engine.dispose()


@app.post("/clean-db")
async def clean_db(query: DBQuery):
    """Fetches data from a database, cleans it, and returns raw and cleaned JSON."""
    try:
        try:
            df = await run_in_threadpool(load_from_db, query.db_url, query.query)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Could not fetch data from the database: {e}")

        result = await run_in_threadpool(run_pipeline, df)
        return {"raw_data": to_records(df), **cleaned_payload(result)}

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("clean-db failed")
        raise HTTPException(status_code=500, detail=f"Error processing database data: {e}")


# ----------------------- API Data Cleaning Endpoint -----------------------------

class APIRequest(BaseModel):
    api_url: str


async def fetch_json(url: str):
    timeout = aiohttp.ClientTimeout(total=15)  # don't wait forever for a slow API
    async with aiohttp.ClientSession(timeout=timeout) as session:
        async with session.get(url) as response:
            if response.status != 200:
                raise HTTPException(status_code=400, detail=f"API returned status {response.status}.")
            return await response.json(content_type=None)


@app.post("/clean-api")
async def clean_api(api_request: APIRequest):
    """Fetches data from an API, cleans it, and returns raw and cleaned JSON."""
    try:
        try:
            data = await fetch_json(api_request.api_url)
        except (aiohttp.ClientError, asyncio.TimeoutError, ValueError) as e:
            raise HTTPException(status_code=400, detail=f"Could not fetch data from the API: {e}")

        df = json_to_dataframe(data)
        result = await run_in_threadpool(run_pipeline, df)
        return {"raw_data": to_records(df), **cleaned_payload(result)}

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("clean-api failed")
        raise HTTPException(status_code=500, detail=f"Error processing API data: {e}")


# ----------------------- AI Insights Endpoint -----------------------------

class AnalyzeRequest(BaseModel):
    data: list[dict]


@app.post("/analyze")
async def analyze(request: AnalyzeRequest):
    """Takes cleaned rows, works out real statistics, and asks the AI to explain them."""
    try:
        df = pd.DataFrame(request.data)
        if df.empty:
            raise HTTPException(status_code=400, detail="There is no data to analyze.")

        insights = await run_in_threadpool(ai_agent.analyze_data, df)
        return {"insights": insights}

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("analyze failed")
        raise HTTPException(status_code=502, detail=f"AI insights failed: {e}")


# ----------------------- Run Server -----------------------------

if __name__ == "__main__":
    import uvicorn

    # "backend:app" (a string, not the app object) is required for reload=True to work
    uvicorn.run("backend:app", host="127.0.0.1", port=8001, reload=True)