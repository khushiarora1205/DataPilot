import psycopg2
from psycopg2 import sql
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
import os
from dotenv import load_dotenv

# Load local configuration from .env
load_dotenv()

# Configuration
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
NEW_DB_NAME = os.getenv("DB_NAME", "demoDb")

if not all([DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, NEW_DB_NAME]):
    raise RuntimeError(
        "Missing database configuration. Set DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, "
        "and DB_NAME in your local .env file."
    )

def create_database():
    """Creates the demoDb database if it doesn't exist."""
    try:
        # Connect to the default 'postgres' database to create a new one
        con = psycopg2.connect(
            dbname="postgres", 
            user=DB_USER, 
            password=DB_PASSWORD, 
            host=DB_HOST,
            port=DB_PORT
        )
        con.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
        cursor = con.cursor()

        # Check if database exists
        cursor.execute(f"SELECT 1 FROM pg_database WHERE datname = '{NEW_DB_NAME}'")
        if cursor.fetchone():
            print(f"⚠️  Database '{NEW_DB_NAME}' already exists.")
        else:
            cursor.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(NEW_DB_NAME)))
            print(f"✅ Database '{NEW_DB_NAME}' created successfully.")
            
        cursor.close()
        con.close()
    except Exception as e:
        print(f"❌ Error creating database: {e}")

def create_table_and_data():
    """Connects to demoDb, creates my_table, and inserts data."""
    try:
        # Connect to the NEW database
        con = psycopg2.connect(
            dbname=NEW_DB_NAME, 
            user=DB_USER, 
            password=DB_PASSWORD, 
            host=DB_HOST,
            port=DB_PORT
        )
        cursor = con.cursor()

        # 1. Create the Table
        create_table_query = """
        CREATE TABLE IF NOT EXISTS my_table (
            id SERIAL PRIMARY KEY,
            name VARCHAR(50),
            age INTEGER,
            city VARCHAR(50),
            salary DOUBLE PRECISION
        );
        """
        cursor.execute(create_table_query)
        print("✅ Table 'my_table' created.")

        # 2. Insert Data (The Clean Data)
        data = [
            (1, 'Alice', 25, 'New York', 50000),
            (2, 'Bob', 30, 'Los Angeles', 60000),
            (3, 'Charlie', 28, 'Chicago', 70000),
            (4, 'David', 35, 'Houston', 80000),
            (5, 'Eve', 40, 'San Francisco', 90000)
        ]
        
        insert_query = """
        INSERT INTO my_table (id, name, age, city, salary) 
        VALUES (%s, %s, %s, %s, %s)
        ON CONFLICT (id) DO NOTHING;
        """
        
        cursor.executemany(insert_query, data)
        con.commit()
        print(f"✅ {len(data)} rows inserted into 'my_table'.")

        cursor.close()
        con.close()

    except Exception as e:
        print(f"❌ Error managing table/data: {e}")

if __name__ == "__main__":
    create_database()
    create_table_and_data()