from backend.database import Base, engine
from backend import models

try:
    Base.metadata.create_all(bind=engine)
    print("SUCCESS: All database tables created successfully!")

except Exception as error:
    print("ERROR: Table creation failed.")
    print(error)