# ========================================
# SMART EXPENSE TRACKER
# DATABASE MANAGEMENT
# ========================================

import sqlite3

DATABASE_NAME = "expenses.db"


# ========================================
# DATABASE CONNECTION
# ========================================

def get_connection():

    connection = sqlite3.connect(DATABASE_NAME)

    connection.row_factory = sqlite3.Row

    return connection


# ========================================
# CREATE DATABASE TABLES
# ========================================

def create_tables():

    connection = get_connection()
  
      # USERS TABLE

    connection.execute("""
        CREATE TABLE IF NOT EXISTS users (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            username TEXT NOT NULL,

            email TEXT NOT NULL UNIQUE,

            password_hash TEXT NOT NULL,

            salt TEXT NOT NULL,

            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
user_id INTEGER REFERENCES users(id)

        )
    """)


    # EXPENSES TABLE

    connection.execute("""
        CREATE TABLE IF NOT EXISTS expenses (

            id INTEGER PRIMARY KEY AUTOINCREMENT,

            title TEXT NOT NULL,

            amount REAL NOT NULL,

            category TEXT NOT NULL,

            expense_date TEXT NOT NULL,

            notes TEXT,
user_id INTEGER REFERENCES users(id)

        )
    """)


        # MONTHLY BUDGET TABLE

    connection.execute("""
        CREATE TABLE IF NOT EXISTS budgets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            month TEXT NOT NULL,
            amount REAL NOT NULL,
            user_id INTEGER NOT NULL REFERENCES users(id),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(user_id, month)
        )
    """)
  
    connection.commit()

    connection.close()


# ========================================
# RUN DATABASE SETUP
# ========================================

if __name__ == "__main__":

    create_tables()

    print("Database and tables created successfully!")

    print("Expenses table ready!")

    print("Monthly budgets table ready!")