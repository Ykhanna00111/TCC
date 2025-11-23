#!/usr/bin/env python3
"""
TheCyberConnect Platform - Simplified FastAPI Application
"""

from fastapi import FastAPI, Request, Form, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from typing import Optional
import uuid
from datetime import datetime, timedelta
from decimal import Decimal

# Initialize FastAPI app
app = FastAPI(title="TheCyberConnect Platform", version="1.0.0")

# Mount static files and templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Simple session management
sessions = {}

# Sample data storage
class DataStorage:
    def __init__(self):
        self.jobs = [
            {
                "id": 1,
                "title": "Senior Cybersecurity Analyst",
                "company": "TechSecure Inc.",
                "location": "San Francisco, CA",
                "salary": "$120,000 - $150,000",
                "type": "full-time",
                "level": "senior",
                "description": "Join our elite cybersecurity team to protect against advanced threats and implement cutting-edge security solutions.",
                "requirements": "5+ years experience, CISSP certification, expertise in SIEM tools",
                "company_logo": None,
                "is_active": True,
                "creator_id": "demo_user",
                "created_at": datetime.now() - timedelta(days=2),
                "updated_at": datetime.now() - timedelta(days=2)
            },
            {
                "id": 2,
                "title": "Penetration Tester",
                "company": "CyberDefense Corp",
                "location": "Remote",
                "salary": "$90,000 - $120,000",
                "type": "remote",
                "level": "mid",
                "description": "Conduct ethical hacking assessments and vulnerability testing for enterprise clients.",
                "requirements": "3+ years pentesting experience, CEH or OSCP certification",
                "company_logo": None,
                "is_active": True,
                "creator_id": "demo_user",
                "created_at": datetime.now() - timedelta(days=1),
                "updated_at": datetime.now() - timedelta(days=1)
            }
        ]
        
        self.courses = [
            {
                "id": 1,
                "title": "Complete Ethical Hacking Course",
                "description": "Master ethical hacking techniques from beginner to advanced level with hands-on labs.",
                "instructor_id": "demo_user",
                "price": "199.99",
                "is_free": False,
                "duration": 40,
                "level": "beginner",
                "category": "Penetration Testing",
                "image_url": None,
                "rating": "4.8",
                "enrollment_count": 1250,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=30),
                "updated_at": datetime.now() - timedelta(days=30)
            },
            {
                "id": 2,
                "title": "Free Cybersecurity Fundamentals",
                "description": "Learn the basics of cybersecurity including threats, vulnerabilities, and defense strategies.",
                "instructor_id": "demo_user",
                "price": "0.00",
                "is_free": True,
                "duration": 12,
                "level": "beginner",
                "category": "Fundamentals",
                "image_url": None,
                "rating": "4.6",
                "enrollment_count": 5800,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=60),
                "updated_at": datetime.now() - timedelta(days=60)
            }
        ]
        
        self.content = [
            {
                "id": 1,
                "title": "Advanced SQL Injection Techniques",
                "description": "Deep dive into modern SQL injection methods and prevention strategies.",
                "author_id": "demo_user",
                "type": "writeup",
                "category": "Web Security",
                "content": "Full technical writeup content here...",
                "image_url": None,
                "video_url": None,
                "views": 3420,
                "likes": 186,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=5),
                "updated_at": datetime.now() - timedelta(days=5)
            },
            {
                "id": 2,
                "title": "Network Security Monitoring Tutorial",
                "description": "Complete guide to setting up effective network monitoring for threat detection.",
                "author_id": "demo_user",
                "type": "tutorial",
                "category": "Network Security",
                "content": "Step-by-step tutorial content...",
                "image_url": None,
                "video_url": None,
                "views": 2180,
                "likes": 124,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=8),
                "updated_at": datetime.now() - timedelta(days=8)
            }
        ]
        
        self.events = [
            {
                "id": 1,
                "title": "Global CTF Championship 2024",
                "description": "Join the world's largest capture-the-flag competition with $50,000 in prizes.",
                "type": "ctf",
                "location": "Virtual",
                "start_date": datetime.now() + timedelta(days=15),
                "end_date": datetime.now() + timedelta(days=17),
                "prize_pool": "$50,000",
                "registration_url": "https://ctf2024.example.com",
                "image_url": None,
                "participant_count": 2400,
                "is_active": True,
                "creator_id": "demo_user",
                "created_at": datetime.now() - timedelta(days=45),
                "updated_at": datetime.now() - timedelta(days=45)
            },
            {
                "id": 2,
                "title": "CyberSec Hackathon 2024",
                "description": "48-hour hackathon focused on developing innovative cybersecurity solutions.",
                "type": "hackathon",
                "location": "New York, NY",
                "start_date": datetime.now() + timedelta(days=25),
                "end_date": datetime.now() + timedelta(days=27),
                "prize_pool": "$25,000",
                "registration_url": None,
                "image_url": None,
                "participant_count": 180,
                "is_active": True,
                "creator_id": "demo_user",
                "created_at": datetime.now() - timedelta(days=20),
                "updated_at": datetime.now() - timedelta(days=20)
            }
        ]
        
        self.news = [
            {
                "id": 1,
                "title": "Major Zero-Day Vulnerability Discovered in Popular Framework",
                "description": "Security researchers have identified a critical vulnerability affecting millions of applications worldwide.",
                "content": "Full news article content with technical details...",
                "category": "breaking",
                "image_url": None,
                "author": "TheCyberConnect Team",
                "source_url": None,
                "is_breaking": True,
                "views": 15600,
                "is_published": True,
                "created_at": datetime.now() - timedelta(hours=6),
                "updated_at": datetime.now() - timedelta(hours=6)
            },
            {
                "id": 2,
                "title": "New Ransomware Campaign Targets Healthcare Sector",
                "description": "Cybercriminals launch sophisticated attacks against hospitals and medical facilities.",
                "content": "Detailed analysis of the ransomware campaign...",
                "category": "alert",
                "image_url": None,
                "author": "Security Analyst",
                "source_url": None,
                "is_breaking": False,
                "views": 8900,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=1),
                "updated_at": datetime.now() - timedelta(days=1)
            }
        ]

# Initialize storage
storage = DataStorage()

# Helper functions
def get_current_user(request: Request):
    session_id = request.cookies.get("session_id")
    if session_id and session_id in sessions:
        user_id = sessions[session_id]
        return {"id": user_id, "email": "demo@example.com", "first_name": "Demo", "last_name": "User"}
    return None

def require_auth(request: Request):
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user

# Routes
@app.get("/", response_class=HTMLResponse)
async def home(request: Request):
    user = get_current_user(request)
    
    # Get sample data for homepage
    jobs = storage.jobs[:6]
    courses = storage.courses[:6]
    content = storage.content[:6]
    events = storage.events[:8]
    news = storage.news[:6]
    
    return templates.TemplateResponse("index.html", {
        "request": request,
        "user": user,
        "jobs": jobs,
        "courses": courses,
        "content": content,
        "events": events,
        "news": news
    })

@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request):
    user = require_auth(request)
    return templates.TemplateResponse("dashboard.html", {
        "request": request,
        "user": user
    })

# Authentication routes
@app.post("/auth/login")
async def login(request: Request):
    # Simple login - create session
    session_id = str(uuid.uuid4())
    sessions[session_id] = "demo_user"
    
    response = RedirectResponse(url="/dashboard", status_code=302)
    response.set_cookie("session_id", session_id, httponly=True)
    return response

@app.post("/auth/logout")
async def logout(request: Request):
    session_id = request.cookies.get("session_id")
    if session_id in sessions:
        del sessions[session_id]
    
    response = RedirectResponse(url="/", status_code=302)
    response.delete_cookie("session_id")
    return response

@app.get("/api/auth/user")
async def get_user_api(request: Request):
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user

# API Routes
@app.get("/api/jobs")
def get_jobs():
    return storage.jobs

@app.get("/api/courses")
def get_courses():
    return storage.courses

@app.get("/api/content")
def get_content():
    return storage.content

@app.get("/api/events")
def get_events():
    return storage.events

@app.get("/api/news")
def get_news():
    return storage.news

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)