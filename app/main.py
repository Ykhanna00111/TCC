from fastapi import FastAPI, Depends, HTTPException, status, Request, Query
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from typing import List, Optional
import os
from datetime import datetime, timedelta
from decimal import Decimal

from . import schemas

# In-memory storage for demo purposes
class InMemoryStorage:
    def __init__(self):
        self.users = {}
        self.jobs = []
        self.courses = []
        self.content = []
        self.events = []
        self.news = []
        self._init_sample_data()
    
    def _init_sample_data(self):
        # Sample jobs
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
        
        # Sample courses
        self.courses = [
            {
                "id": 1,
                "title": "Complete Ethical Hacking Course",
                "description": "Master ethical hacking techniques from beginner to advanced level with hands-on labs.",
                "instructor_id": "demo_user",
                "price": Decimal("199.99"),
                "is_free": False,
                "duration": 40,
                "level": "beginner",
                "category": "Penetration Testing",
                "image_url": None,
                "rating": Decimal("4.8"),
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
                "price": Decimal("0.00"),
                "is_free": True,
                "duration": 12,
                "level": "beginner",
                "category": "Fundamentals",
                "image_url": None,
                "rating": Decimal("4.6"),
                "enrollment_count": 5800,
                "is_published": True,
                "created_at": datetime.now() - timedelta(days=60),
                "updated_at": datetime.now() - timedelta(days=60)
            }
        ]
        
        # Sample content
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
        
        # Sample events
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
        
        # Sample news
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

storage = InMemoryStorage()

app = FastAPI(title="TheCyberConnect Platform", version="1.0.0")

# Mount static files and templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Simple session management (in production, use proper session management)
sessions = {}

def get_current_user(request: Request):
    """Mock authentication for development - replace with proper auth in production"""
    session_id = request.cookies.get("session_id")
    if session_id and session_id in sessions:
        user_id = sessions[session_id]
        return {"id": user_id, "email": "demo@example.com", "first_name": "Demo", "last_name": "User"}
    return None

def require_auth(request: Request):
    """Require authentication"""
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user

# Root route - serve the main page
@app.get("/", response_class=HTMLResponse)
async def read_root(request: Request):
    user = get_current_user(request)
    
    # Get recent data for homepage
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

# Authentication routes (simplified for development)
@app.post("/auth/login")
async def login(user_id: str = "demo_user"):
    """Simple login for development"""
    import uuid
    session_id = str(uuid.uuid4())
    sessions[session_id] = user_id
    
    response = RedirectResponse(url="/", status_code=302)
    response.set_cookie("session_id", session_id)
    return response

@app.post("/auth/logout")
async def logout(request: Request):
    """Logout"""
    session_id = request.cookies.get("session_id")
    if session_id in sessions:
        del sessions[session_id]
    
    response = RedirectResponse(url="/", status_code=302)
    response.delete_cookie("session_id")
    return response

@app.get("/api/auth/user")
async def get_current_user_api(request: Request):
    """Get current user info"""
    user = get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user

# Dashboard routes
@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request):
    user = require_auth(request)
    return templates.TemplateResponse("dashboard.html", {
        "request": request,
        "user": user
    })

# Job API routes
@app.get("/api/jobs")
def read_jobs(
    skip: int = 0,
    limit: int = 100,
    location: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    search: Optional[str] = Query(None)
):
    jobs = storage.jobs
    
    # Apply filters
    if location and location != "all":
        jobs = [j for j in jobs if location.lower() in j["location"].lower()]
    if type:
        jobs = [j for j in jobs if j["type"] == type]
    if level:
        jobs = [j for j in jobs if j["level"] == level]
    if search:
        jobs = [j for j in jobs if search.lower() in j["title"].lower() or 
                search.lower() in j["company"].lower() or 
                search.lower() in j["description"].lower()]
    
    return jobs[skip:skip+limit]

@app.get("/api/jobs/{job_id}")
def read_job(job_id: int):
    job = next((j for j in storage.jobs if j["id"] == job_id), None)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

@app.post("/api/jobs")
def create_job(job: schemas.JobCreate, request: Request):
    user = require_auth(request)
    new_job = job.dict()
    new_job["id"] = len(storage.jobs) + 1
    new_job["creator_id"] = user["id"]
    new_job["created_at"] = datetime.now()
    new_job["updated_at"] = datetime.now()
    storage.jobs.append(new_job)
    return new_job

@app.put("/api/jobs/{job_id}")
def update_job(job_id: int, job_update: schemas.JobUpdate, request: Request):
    user = require_auth(request)
    job = next((j for j in storage.jobs if j["id"] == job_id), None)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    
    update_data = job_update.dict(exclude_unset=True)
    job.update(update_data)
    job["updated_at"] = datetime.now()
    return job

@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: int, request: Request):
    user = require_auth(request)
    job = next((j for j in storage.jobs if j["id"] == job_id), None)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    job["is_active"] = False
    return {"message": "Job deleted successfully"}

# Course API routes
@app.get("/api/courses")
def read_courses(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    is_free: Optional[bool] = Query(None)
):
    courses = storage.courses
    
    # Apply filters
    if category:
        courses = [c for c in courses if c["category"] == category]
    if level:
        courses = [c for c in courses if c["level"] == level]
    if is_free is not None:
        courses = [c for c in courses if c["is_free"] == is_free]
    
    return courses[skip:skip+limit]

@app.get("/api/courses/{course_id}")
def read_course(course_id: int):
    course = next((c for c in storage.courses if c["id"] == course_id), None)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return course

@app.post("/api/courses")
def create_course(course: schemas.CourseCreate, request: Request):
    user = require_auth(request)
    new_course = course.dict()
    new_course["id"] = len(storage.courses) + 1
    new_course["instructor_id"] = user["id"]
    new_course["created_at"] = datetime.now()
    new_course["updated_at"] = datetime.now()
    storage.courses.append(new_course)
    return new_course

# Content API routes
@app.get("/api/content")
def read_content(
    skip: int = 0,
    limit: int = 100,
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None)
):
    content = storage.content
    
    # Apply filters
    if type:
        content = [c for c in content if c["type"] == type]
    if category:
        content = [c for c in content if c["category"] == category]
    
    return content[skip:skip+limit]

@app.get("/api/content/{content_id}")
def read_content_item(content_id: int):
    content = next((c for c in storage.content if c["id"] == content_id), None)
    if content is None:
        raise HTTPException(status_code=404, detail="Content not found")
    # Increment views
    content["views"] += 1
    return content

@app.post("/api/content")
def create_content(content: schemas.ContentCreate, request: Request):
    user = require_auth(request)
    new_content = content.dict()
    new_content["id"] = len(storage.content) + 1
    new_content["author_id"] = user["id"]
    new_content["created_at"] = datetime.now()
    new_content["updated_at"] = datetime.now()
    storage.content.append(new_content)
    return new_content

@app.post("/api/content/{content_id}/like")
def like_content(content_id: int, request: Request):
    user = require_auth(request)
    content = next((c for c in storage.content if c["id"] == content_id), None)
    if content is None:
        raise HTTPException(status_code=404, detail="Content not found")
    content["likes"] += 1
    return {"message": "Content liked successfully"}

# Event API routes
@app.get("/api/events")
def read_events(
    skip: int = 0,
    limit: int = 100,
    type: Optional[str] = Query(None)
):
    events = storage.events
    
    # Apply filters
    if type:
        events = [e for e in events if e["type"] == type]
    
    return events[skip:skip+limit]

@app.get("/api/events/{event_id}")
def read_event(event_id: int):
    event = next((e for e in storage.events if e["id"] == event_id), None)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event

@app.post("/api/events")
def create_event(event: schemas.EventCreate, request: Request):
    user = require_auth(request)
    new_event = event.dict()
    new_event["id"] = len(storage.events) + 1
    new_event["creator_id"] = user["id"]
    new_event["created_at"] = datetime.now()
    new_event["updated_at"] = datetime.now()
    storage.events.append(new_event)
    return new_event

# News API routes
@app.get("/api/news")
def read_news(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = Query(None)
):
    news = storage.news
    
    # Apply filters
    if category:
        news = [n for n in news if n["category"] == category]
    
    return news[skip:skip+limit]

@app.get("/api/news/{news_id}")
def read_news_item(news_id: int):
    news = next((n for n in storage.news if n["id"] == news_id), None)
    if news is None:
        raise HTTPException(status_code=404, detail="News not found")
    # Increment views
    news["views"] += 1
    return news

@app.post("/api/news")
def create_news(news: schemas.NewsCreate):
    new_news = news.dict()
    new_news["id"] = len(storage.news) + 1
    new_news["created_at"] = datetime.now()
    new_news["updated_at"] = datetime.now()
    storage.news.append(new_news)
    return new_news

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)