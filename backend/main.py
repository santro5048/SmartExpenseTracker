# ========================================
# SMART EXPENSE TRACKER
# FASTAPI BACKEND
# ========================================

from fastapi import FastAPI, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import re
import hashlib
import secrets
import os
from datetime import datetime, timedelta, timezone
import jwt

from database import get_connection, create_tables

# PASSWORD SECURITY

def hash_password(password: str, salt: str = None):

    if salt is None:
        salt = secrets.token_hex(16)

    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode(),
        bytes.fromhex(salt),
        600000
    ).hex()

    return password_hash, salt

# VERIFY PASSWORD

def verify_password(password: str, password_hash: str, salt: str):

    new_hash, _ = hash_password(password, salt)

    return secrets.compare_digest(new_hash, password_hash)

# JWT CONFIGURATION

SECRET_KEY_FILE = os.path.join(
    os.path.dirname(__file__),
    "secret.key"
)

if os.path.exists(SECRET_KEY_FILE):
    with open(SECRET_KEY_FILE, "r") as file:
        SECRET_KEY = file.read().strip()
else:
    SECRET_KEY = secrets.token_hex(32)

    with open(SECRET_KEY_FILE, "w") as file:
        file.write(SECRET_KEY)

ALGORITHM = "HS256"

ACCESS_TOKEN_EXPIRE_MINUTES = 60

# AUTHENTICATION SECURITY

security = HTTPBearer(auto_error=False)

# CREATE ACCESS TOKEN

def create_access_token(user_id: int):

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    return jwt.encode(
        payload,
        SECRET_KEY,
        algorithm=ALGORITHM
    )


# VERIFY ACCESS TOKEN

def verify_access_token(token: str):

    try:
        payload = jwt.decode(
            token,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )

        return int(payload["sub"])

    except (jwt.InvalidTokenError, ValueError, KeyError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )
      # GET CURRENT USER

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):

    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    user_id = verify_access_token(credentials.credentials)

    connection = get_connection()

    user = connection.execute(
        "SELECT id, username, email FROM users WHERE id = ?",
        (user_id,)
    ).fetchone()

    connection.close()

    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return dict(user)
# ========================================
# APPLICATION
# ========================================

app = FastAPI(
    title="Smart Expense Tracker",
    description="Personal Finance Management API",
    version="2.0.0"
)


# ========================================
# CORS CONFIGURATION
# ========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)


# ========================================
# DATABASE INITIALIZATION
# ========================================

create_tables()


# ========================================
# DATA MODELS
# ========================================

class Expense(BaseModel):
    title: str
    amount: float
    category: str
    expense_date: str
    notes: Optional[str] = None


class Budget(BaseModel):
    month: str
    amount: float


class RecurringExpense(BaseModel):
    title: str
    amount: float
    category: str
    day_of_month: int
    notes: Optional[str] = None

  # USER REGISTRATION MODEL

class UserRegister(BaseModel):
    username: str
    email: str
    password: str

# USER LOGIN MODEL

class UserLogin(BaseModel):
    email: str
    password: str


class DeleteAccountRequest(BaseModel):
    password: str

  # USER REGISTRATION

@app.post("/register")
def register_user(user: UserRegister):

    username = user.username.strip()
    email = user.email.strip().lower()

    if not username:
        raise HTTPException(
            status_code=400,
            detail="Username is required"
        )

    if len(user.password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters"
        )

    connection = get_connection()

    existing_user = connection.execute(
        "SELECT id FROM users WHERE email = ?",
        (email,)
    ).fetchone()

    if existing_user:
        connection.close()
        raise HTTPException(
            status_code=409,
            detail="Email already registered"
        )

    password_hash, salt = hash_password(user.password)

    cursor = connection.execute(
        """
        INSERT INTO users
        (username, email, password_hash, salt)
        VALUES (?, ?, ?, ?)
        """,
        (username, email, password_hash, salt)
    )

    connection.commit()

    user_id = cursor.lastrowid

    connection.close()

    return {
        "message": "Registration successful",
        "user_id": user_id
    }

  # USER LOGIN

@app.post("/login")
def login_user(user: UserLogin):

    email = user.email.strip().lower()

    connection = get_connection()

    existing_user = connection.execute(
        "SELECT * FROM users WHERE email = ?",
        (email,)
    ).fetchone()

    connection.close()

    if existing_user is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not verify_password(
        user.password,
        existing_user["password_hash"],
        existing_user["salt"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    access_token = create_access_token(
        existing_user["id"]
    )

    return {
        "message": "Login successful",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": existing_user["id"],
            "username": existing_user["username"],
            "email": existing_user["email"]
        }
    }

  # GET CURRENT USER

@app.get("/me")
def get_my_profile(
    current_user: dict = Depends(get_current_user)
):
    return {
        "message": "User profile retrieved successfully",
        "user": current_user
    }

  # ========================================
# DELETE USER ACCOUNT
# ========================================

@app.delete("/account")
def delete_account(
    request: DeleteAccountRequest,
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    try:
        # VERIFY PASSWORD

        user = connection.execute(
            """
            SELECT password_hash, salt
            FROM users
            WHERE id = ?
            """,
            (current_user["id"],)
        ).fetchone()

        if user is None or not verify_password(
            request.password,
            user["password_hash"],
            user["salt"]
        ):
            raise HTTPException(
                status_code=401,
                detail="Incorrect password"
            )

        # DELETE USER DATA

        connection.execute(
            "DELETE FROM expenses WHERE user_id = ?",
            (current_user["id"],)
        )

        connection.execute(
            "DELETE FROM budgets WHERE user_id = ?",
            (current_user["id"],)
        )

        connection.execute(
            "DELETE FROM recurring_expenses WHERE user_id = ?",
            (current_user["id"],)
        )

        connection.execute(
            "DELETE FROM users WHERE id = ?",
            (current_user["id"],)
        )

        connection.commit()

        return {
            "message": "Account and all associated data deleted successfully"
        }

    except HTTPException:
        connection.rollback()
        raise

    except Exception:
        connection.rollback()
        raise HTTPException(
            status_code=500,
            detail="Account deletion failed"
        )

    finally:
        connection.close()
# ========================================
# HOME
# ========================================

@app.get("/")
def home():

    return {
        "message": "Welcome to Smart Expense Tracker!",
        "status": "Backend is running successfully",
        "version": "2.0.0"
    }


# ========================================
# HEALTH CHECK
# ========================================

@app.get("/health")
def health_check():

    return {
        "status": "healthy"
    }

# ========================================
# GET ALL EXPENSES
# ========================================

@app.get("/expenses")
def get_expenses(
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    expenses = connection.execute(
        """
        SELECT * FROM expenses
        WHERE user_id = ?
        ORDER BY id DESC
        """,
        (current_user["id"],)
    ).fetchall()

    connection.close()

    return [
        dict(expense)
        for expense in expenses
    ]


# ========================================
# ADD EXPENSE
# ========================================

@app.post("/expenses")
def add_expense(
    expense: Expense,
    current_user: dict = Depends(get_current_user)
):

    if expense.amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Amount must be greater than zero"
        )

    connection = get_connection()

    cursor = connection.execute(
        """
        INSERT INTO expenses
        (title, amount, category, expense_date, notes, user_id)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            expense.title,
            expense.amount,
            expense.category,
            expense.expense_date,
            expense.notes,
            current_user["id"]
        )
    )

    connection.commit()

    expense_id = cursor.lastrowid

    connection.close()

    return {
        "message": "Expense added successfully",
        "expense_id": expense_id
    }

  # ========================================
# EDIT EXPENSE
# ========================================

@app.put("/expenses/{expense_id}")
def update_expense(
    expense_id: int,
    expense: Expense,
    current_user: dict = Depends(get_current_user)
):

    if expense.amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Amount must be greater than zero"
        )

    connection = get_connection()

    cursor = connection.execute(
        """
        UPDATE expenses
        SET title = ?, amount = ?, category = ?,
            expense_date = ?, notes = ?
        WHERE id = ? AND user_id = ?
        """,
        (
            expense.title,
            expense.amount,
            expense.category,
            expense.expense_date,
            expense.notes,
            expense_id,
            current_user["id"]
        )
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Expense not found"
        )

    return {
        "message": "Expense updated successfully"
    }

# ========================================
# DELETE EXPENSE
# ========================================

@app.delete("/expenses/{expense_id}")
def delete_expense(
    expense_id: int,
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    cursor = connection.execute(
        """
        DELETE FROM expenses
        WHERE id = ? AND user_id = ?
        """,
        (expense_id, current_user["id"])
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Expense not found"
        )

    return {
        "message": "Expense deleted successfully"
    }


# ========================================
# SET OR UPDATE MONTHLY BUDGET
# ========================================

@app.post("/budgets")
def set_budget(
    budget: Budget,
    current_user: dict = Depends(get_current_user)
):

    if not re.fullmatch(
        r"\d{4}-(0[1-9]|1[0-2])",
        budget.month
    ):
        raise HTTPException(
            status_code=400,
            detail="Month must use YYYY-MM format"
        )

    if budget.amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Budget must be greater than zero"
        )

    connection = get_connection()

    connection.execute(
        """
        INSERT INTO budgets (month, amount, user_id)
        VALUES (?, ?, ?)

        ON CONFLICT(user_id, month)

        DO UPDATE SET amount = excluded.amount
        """,
        (
            budget.month,
            budget.amount,
            current_user["id"]
        )
    )

    connection.commit()
    connection.close()

    return {
        "message": "Monthly budget saved successfully",
        "month": budget.month,
        "amount": budget.amount
    }

# ========================================
# GET ALL BUDGETS
# ========================================

@app.get("/budgets")
def get_budgets(
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    budgets = connection.execute(
        """
        SELECT * FROM budgets
        WHERE user_id = ?
        ORDER BY month DESC
        """,
        (current_user["id"],)
    ).fetchall()

    connection.close()

    return [
        dict(budget)
        for budget in budgets
    ]


# ========================================
# GET MONTHLY BUDGET SUMMARY
# ========================================

@app.get("/budgets/{month}")
def get_monthly_budget(
    month: str,
    current_user: dict = Depends(get_current_user)
):

    if not re.fullmatch(
        r"\d{4}-(0[1-9]|1[0-2])",
        month
    ):
        raise HTTPException(
            status_code=400,
            detail="Month must use YYYY-MM format"
        )

    connection = get_connection()

    # GET USER'S BUDGET

    budget = connection.execute(
        """
        SELECT amount
        FROM budgets
        WHERE month = ? AND user_id = ?
        """,
        (month, current_user["id"])
    ).fetchone()

    # GET USER'S MONTHLY SPENDING

    spending = connection.execute(
        """
        SELECT COALESCE(SUM(amount), 0) AS total
        FROM expenses
        WHERE substr(expense_date, 1, 7) = ?
        AND user_id = ?
        """,
        (month, current_user["id"])
    ).fetchone()

    connection.close()

    budget_amount = (
        float(budget["amount"])
        if budget else 0
    )

    total_spending = float(spending["total"])

    remaining = budget_amount - total_spending

    if budget_amount == 0:
        status = "budget_not_set"

    elif remaining < 0:
        status = "exceeded"

    elif total_spending >= budget_amount * 0.8:
        status = "warning"

    else:
        status = "within_budget"

    percentage = (
        (total_spending / budget_amount) * 100
        if budget_amount > 0
        else 0
    )

    return {
        "month": month,
        "budget": budget_amount,
        "total_spending": total_spending,
        "remaining": remaining,
        "percentage_used": round(percentage, 2),
        "status": status
    }

    # GET BUDGET

    budget = connection.execute(
        """
        SELECT amount
        FROM budgets
        WHERE month = ?
        """,
        (month,)
    ).fetchone()

    # GET MONTHLY SPENDING

    spending = connection.execute(
        """
        SELECT COALESCE(SUM(amount), 0) AS total
        FROM expenses
        WHERE substr(expense_date, 1, 7) = ?
        """,
        (month,)
    ).fetchone()

    connection.close()

    budget_amount = (
        float(budget["amount"])
        if budget else 0
    )

    total_spending = float(spending["total"])

    remaining = budget_amount - total_spending

    if budget_amount == 0:
        status = "budget_not_set"

    elif remaining < 0:
        status = "exceeded"

    elif total_spending >= budget_amount * 0.8:
        status = "warning"

    else:
        status = "within_budget"

    percentage = (
        (total_spending / budget_amount) * 100
        if budget_amount > 0
        else 0
    )

    return {
        "month": month,
        "budget": budget_amount,
        "total_spending": total_spending,
        "remaining": remaining,
        "percentage_used": round(percentage, 2),
        "status": status
    }


# ADD RECURRING EXPENSE

@app.post("/recurring-expenses")
def add_recurring_expense(
    expense: RecurringExpense,
    current_user: dict = Depends(get_current_user)
):

    if expense.amount <= 0:
        raise HTTPException(
            status_code=400,
            detail="Amount must be greater than zero"
        )

    if expense.day_of_month < 1 or expense.day_of_month > 31:
        raise HTTPException(
            status_code=400,
            detail="Day must be between 1 and 31"
        )

    connection = get_connection()

    cursor = connection.execute(
        """
        INSERT INTO recurring_expenses
        (title, amount, category, day_of_month, notes, user_id)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            expense.title,
            expense.amount,
            expense.category,
            expense.day_of_month,
            expense.notes,
            current_user["id"]
        )
    )

    connection.commit()
    expense_id = cursor.lastrowid
    connection.close()

    return {
        "message": "Recurring expense added successfully",
        "recurring_expense_id": expense_id
    }

# ========================================
# GET RECURRING EXPENSES
# ========================================

@app.get("/recurring-expenses")
def get_recurring_expenses(
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    expenses = connection.execute(
        """
        SELECT * FROM recurring_expenses
        WHERE user_id = ?
        ORDER BY id DESC
        """,
        (current_user["id"],)
    ).fetchall()

    connection.close()

    return [
        dict(expense)
        for expense in expenses
    ]

# ========================================
# DELETE RECURRING EXPENSE
# ========================================

@app.delete("/recurring-expenses/{expense_id}")
def delete_recurring_expense(
    expense_id: int,
    current_user: dict = Depends(get_current_user)
):

    connection = get_connection()

    cursor = connection.execute(
        """
        DELETE FROM recurring_expenses
        WHERE id = ? AND user_id = ?
        """,
        (expense_id, current_user["id"])
    )

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Recurring expense not found"
        )

    return {
        "message": "Recurring expense deleted successfully"
    }