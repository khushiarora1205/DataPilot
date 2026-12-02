import psycopg2
import os
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# --- CONNECTION DETAILS ---
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = os.getenv("DB_PORT", "5432")
DB_NAME = os.getenv("DB_NAME", "demoDb")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")

if not all([DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_NAME]):
    raise RuntimeError(
        "Missing database configuration. Set DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, "
        "and DB_NAME in your local .env file."
    )

try:
    print(f"🔌 Attempting to connect to '{DB_NAME}' as '{DB_USER}'...")
    
    # Connect to PostgreSQL database
    connection = psycopg2.connect(
        dbname=DB_NAME,
        user=DB_USER,
        password=DB_PASSWORD,
        host=DB_HOST,
        port=DB_PORT
    )
    
    cursor = connection.cursor()
    print("✅ PostgreSQL Connection Successful!")

    # Execute a test query to list all tables in the 'public' schema
    print(f"\n📊 Tables in '{DB_NAME}':")
    cursor.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public';")
    tables = cursor.fetchall() #to fetch all table names
    
    if tables:
        for table in tables:
            print(f"   - {table[0]}")  # Should print 'my_table'
    else:
        print("   (No tables found)")

    # Close connection
    cursor.close()
    connection.close() # Closing the connection
    print("\n🔒 Connection Closed.")

except Exception as e:
    print(f"\n❌ Error connecting to PostgreSQL: {e}")
    print("💡 Tip: Check if your PostgreSQL server is running with: 'brew services list'")