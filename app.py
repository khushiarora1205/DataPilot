import io
import os

import pandas as pd
import plotly.express as px
import requests
import streamlit as st

# FastAPI Backend URL
FASTAPI_URL = "http://127.0.0.1:8001"
CLEAN_TIMEOUT = 300    # seconds. AI steps can take a while.
ANALYZE_TIMEOUT = 120

# Streamlit UI Configuration
st.set_page_config(page_title="AI-Powered Data Cleaning & EDA", layout="wide")


# ----------------------- Helpers -----------------------------

def call_backend(path, timeout, **kwargs):
    """POSTs to the backend. Returns the JSON answer, or None after showing a helpful error."""
    try:
        response = requests.post(f"{FASTAPI_URL}{path}", timeout=timeout, **kwargs)
    except requests.exceptions.ConnectionError:
        st.error("❌ Can't reach the backend. Is it running? Start it with: python backend.py")
        return None
    except requests.exceptions.Timeout:
        st.error("❌ The backend took too long to answer. Try a smaller file.")
        return None

    if response.status_code != 200:
        try:
            detail = response.json().get("detail", response.text)
        except ValueError:
            detail = response.text
        st.error(f"❌ {detail}")
        return None

    return response.json()


def read_uploaded_file(uploaded_file):
    """Reads the uploaded file for the preview. Returns None (after showing an error) if it can't."""
    contents = uploaded_file.getvalue()
    try:
        if uploaded_file.name.lower().endswith(".csv"):
            try:
                return pd.read_csv(io.BytesIO(contents))
            except UnicodeDecodeError:
                return pd.read_csv(io.BytesIO(contents), encoding="latin-1")
        return pd.read_excel(io.BytesIO(contents))
    except Exception as e:
        st.error(f"❌ Could not read this file: {e}")
        return None


def is_id_column(name):
    name = str(name).lower()
    return name == "id" or name.endswith("_id")


def store_result(payload, source_name):
    """Keeps the results in session_state so they survive reruns (downloads, tab clicks, ...)."""
    st.session_state.result = {
        "raw": pd.DataFrame(payload["raw_data"]),
        "cleaned": pd.DataFrame(payload["cleaned_data"]),
        "cleaned_records": payload["cleaned_data"],
        "change_log": payload.get("change_log", []),
        "warnings": payload.get("warnings", []),
        "source_name": source_name,
    }
    if "insights" in st.session_state:  # old insights belong to the old data
        del st.session_state["insights"]


def change_log_table(change_log):
    columns = ["source", "step", "column", "action", "count", "reason"]
    table = pd.DataFrame(change_log)
    for col in columns:
        if col not in table.columns:
            table[col] = ""
    table = table[columns]
    table["source"] = table["source"].map({"ai": "🤖 AI", "rule": "📏 Rule"}).fillna(table["source"])
    table["count"] = table["count"].apply(lambda x: "" if pd.isna(x) or x == "" else str(int(x)))
    return table.fillna("")


def show_result(result):
    raw, cleaned = result["raw"], result["cleaned"]
    change_log, warnings = result["change_log"], result["warnings"]

    st.subheader("🔄 Before vs After Cleaning")
    st.caption(f"Showing results for: {result['source_name']}")

    for message in warnings:
        st.warning(f"⚠️ {message}")

    blanks_before = int(raw.isnull().sum().sum())
    blanks_after = int(cleaned.isnull().sum().sum())
    ai_changes = sum(1 for entry in change_log if entry.get("source") == "ai")

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Rows", len(cleaned), delta=int(len(cleaned) - len(raw)), delta_color="off")
    m2.metric("Blank values", blanks_after, delta=blanks_after - blanks_before, delta_color="inverse")
    m3.metric("Changes made", len(change_log))
    m4.metric("...decided by AI", ai_changes)

    if blanks_after:
        st.caption(
            "Some blanks were left on purpose (IDs, dates, and columns that are mostly blank). "
            "See the change log for the reason."
        )

    cleaned_tab, raw_tab, log_tab = st.tabs(["✅ Cleaned data", "📄 Raw data", "📝 Change log"])
    with cleaned_tab:
        st.dataframe(cleaned)
    with raw_tab:
        st.dataframe(raw)
    with log_tab:
        if change_log:
            st.dataframe(change_log_table(change_log))
        else:
            st.info("No changes were needed.")

    stem = os.path.splitext(result["source_name"])[0] or "data"
    d1, d2 = st.columns(2)
    d1.download_button(
        "⬇️ Download cleaned data (CSV)",
        cleaned.to_csv(index=False).encode("utf-8"),
        file_name=f"cleaned_{stem}.csv",
        mime="text/csv",
    )
    if change_log:
        d2.download_button(
            "⬇️ Download change log (CSV)",
            change_log_table(change_log).to_csv(index=False).encode("utf-8"),
            file_name=f"change_log_{stem}.csv",
            mime="text/csv",
        )


# Create Tabs
cleaning_tab, eda_tab = st.tabs(["Data Cleaning", "EDA Dashboard"])

# ----------------------- Data Cleaning Tab -----------------------------
with cleaning_tab:
    st.sidebar.header("📊 Data Source Selection")
    data_source = st.sidebar.radio(
        "Select Data Source:",
        ["CSV/Excel", "Database Query", "API Data"],
        index=0
    )

    st.markdown("""
    # ✏️ **AI-Powered Data Cleaning**
    *Clean your data effortlessly using rules plus AI advice!*
    """)
    st.caption(
        "🔒 The AI only receives column summaries (statistics and lists of distinct category values), "
        "not your full table. It advises; the actual changes are made by code and recorded in the change log."
    )

    # ✅ Handling CSV/Excel Upload
    if data_source == "CSV/Excel":
        st.subheader("📂 Upload File for Cleaning")
        uploaded_file = st.file_uploader("Choose a CSV or Excel file", type=["csv", "xlsx"])

        if uploaded_file is not None:
            preview = read_uploaded_file(uploaded_file)

            if preview is not None:
                st.write("### 🔍 Raw Data Preview:")
                st.dataframe(preview)

                if st.button("🚀 Clean Data"):
                    files = {"file": (uploaded_file.name, uploaded_file.getvalue())}
                    with st.spinner("Cleaning your data... (the AI steps can take a little while)"):
                        payload = call_backend("/clean-data", CLEAN_TIMEOUT, files=files)
                    if payload:
                        store_result(payload, uploaded_file.name)

    # ✅ Handling Database Query
    elif data_source == "Database Query":
        st.subheader("🔍 Enter Database Query")
        db_url = st.text_input(
            "Database Connection URL:",
            type="password",  # the URL contains your password
            placeholder="postgresql://user:password@localhost:5432/db",
        )
        query = st.text_area("Enter SQL Query:", "SELECT * FROM my_table;")

        if st.button("📥 Fetch & Clean Data"):
            if not db_url.strip():
                st.warning("Please enter a database connection URL.")
            else:
                with st.spinner("Fetching and cleaning your data..."):
                    payload = call_backend("/clean-db", CLEAN_TIMEOUT, json={"db_url": db_url, "query": query})
                if payload:
                    store_result(payload, "database")

    # ✅ Handling API Data
    elif data_source == "API Data":
        st.subheader("🌐 Fetch Data from API")
        api_url = st.text_input("Enter API Endpoint:", "https://jsonplaceholder.typicode.com/posts")

        if st.button("📥 Fetch & Clean Data"):
            with st.spinner("Fetching and cleaning your data..."):
                payload = call_backend("/clean-api", CLEAN_TIMEOUT, json={"api_url": api_url})
            if payload:
                store_result(payload, "api")

    # Results stay on screen until new data is cleaned
    if "result" in st.session_state:
        st.markdown("---")
        show_result(st.session_state.result)

# ----------------------- EDA Dashboard Tab -----------------------------
with eda_tab:
    st.markdown("""
    # 📊 **EDA Dashboard**
    *Explore your data with visualizations and insights!*
    """)

    if "result" in st.session_state:
        result = st.session_state.result
        raw, cleaned = result["raw"], result["cleaned"]

        # Key Metrics
        st.subheader("🔑 Key Metrics")
        blanks_before = int(raw.isnull().sum().sum())
        blanks_after = int(cleaned.isnull().sum().sum())
        k1, k2, k3, k4 = st.columns(4)
        k1.metric("Total Rows", cleaned.shape[0])
        k2.metric("Total Columns", cleaned.shape[1])
        k3.metric("Blank values (before)", blanks_before)
        k4.metric("Blank values (after)", blanks_after)

        # Missing values by column, before vs after
        missing = pd.DataFrame({
            "Before cleaning": raw.isnull().sum().reindex(cleaned.columns).fillna(0).astype(int),
            "After cleaning": cleaned.isnull().sum().astype(int),
        })
        missing = missing[(missing != 0).any(axis=1)]
        if not missing.empty:
            st.subheader("🕳️ Blank Values by Column")
            st.dataframe(missing)

        # Correlation Heatmap
        st.subheader("📈 Correlation Heatmap")
        numeric_cols = [c for c in cleaned.select_dtypes(include="number").columns if not is_id_column(c)]
        if len(numeric_cols) >= 2:
            corr = cleaned[numeric_cols].corr()
            fig = px.imshow(corr, text_auto=True, title="Correlation Heatmap",
                            color_continuous_scale="RdBu_r", zmin=-1, zmax=1)
            st.plotly_chart(fig)
            st.caption(
                "Calculated on the cleaned data. Blanks filled with an average can weaken correlations, "
                "so treat them as a rough guide."
            )
        else:
            st.write("At least two numeric columns are needed for a correlation heatmap.")

        # Distribution Plot
        st.subheader("📊 Distribution Plot")
        column = st.selectbox("Select a column to visualize:", cleaned.columns)
        if column:
            fig = px.histogram(cleaned, x=column, title=f"Distribution of {column}")
            st.plotly_chart(fig)

        # AI-Powered Insights (the AI is called by the backend; the app never needs the API key)
        st.subheader("🤖 AI-Powered Insights")
        st.caption("Statistics are calculated with code first; the AI only explains them.")
        if st.button("🤖 Generate AI Insights"):
            with st.spinner("Analyzing data patterns..."):
                payload = call_backend("/analyze", ANALYZE_TIMEOUT, json={"data": result["cleaned_records"]})
            if payload:
                st.session_state.insights = payload["insights"]

        if "insights" in st.session_state:  # stays visible when you change the column above
            st.success("### AI Insights")
            st.markdown(st.session_state.insights)
    else:
        st.warning("⚠️ No data available for analysis. Please clean or fetch data first.")

# Footer
st.markdown("""
---
🚀 *Built with **Streamlit + FastAPI + AI** for automated data cleaning and EDA* 🔥
""")