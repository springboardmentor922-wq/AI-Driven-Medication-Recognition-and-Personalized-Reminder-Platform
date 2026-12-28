
from sqlalchemy import create_engine, inspect
from app.database import engine

db_engine = create_engine(engine.url.set(database="pillsync"))
inspector = inspect(db_engine)

print("\nPILLSYNC DATABASE TABLE STRUCTURE\n")

for table in sorted(inspector.get_table_names()):
    print(f"\nTABLE: {table}")

    for column in inspector.get_columns(table):
        print(
            f"  {column['name']} "
            f"({column['type']})"
        )

db_engine.dispose()
