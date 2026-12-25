# Smart Expense Tracker

A secure personal expense tracking application built using Python FastAPI, SQLite, HTML, CSS and JavaScript.

## Features

- User Registration and Login
- JWT Authentication
- Secure Password Hashing
- Add, Edit and Delete Expenses
- Monthly Budget Management
- Recurring Expenses
- Expense History
- Expense Charts and Analytics
- CSV Export
- Multi-user Data Isolation
- Account Deletion

## Technologies Used

### Backend
- Python
- FastAPI
- SQLite
- PyJWT

### Frontend
- HTML
- CSS
- JavaScript
- Chart.js

## Project Structure

SmartExpenseTracker/
- backend/
- frontend/
- docs/
- backup/
- .gitignore
- README.md

## Backend Setup

Install dependencies:

pip install -r requirements.txt

Start the server:

uvicorn main:app --reload --host 0.0.0.0 --port 8000

API Documentation:

http://127.0.0.1:8000/docs

## Security

- JWT-based authentication
- Password hashing
- User-specific data access
- Sensitive files excluded using .gitignore

## Project Status

Under Development.

## Developer

Santhosh S