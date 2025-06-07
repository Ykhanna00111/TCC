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
                "author": "CyberInfoSec Team",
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

app = FastAPI(title="CyberInfoSec Platform", version="1.0.0")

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
async def get_current_user_api(request: Request, db: Session = Depends(get_db)):
    """Get current user info"""
    user = get_current_user(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user

# Dashboard routes
@app.get("/dashboard", response_class=HTMLResponse)
async def dashboard(request: Request, db: Session = Depends(get_db)):
    user = require_auth(request, db)
    return templates.TemplateResponse("dashboard.html", {
        "request": request,
        "user": user
    })

# Job API routes
@app.get("/api/jobs", response_model=List[schemas.Job])
def read_jobs(
    skip: int = 0,
    limit: int = 100,
    location: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    return crud.get_jobs(db, skip=skip, limit=limit, location=location, 
                        job_type=type, level=level, search=search)

@app.get("/api/jobs/{job_id}", response_model=schemas.Job)
def read_job(job_id: int, db: Session = Depends(get_db)):
    job = crud.get_job(db, job_id=job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

@app.post("/api/jobs", response_model=schemas.Job)
def create_job(
    job: schemas.JobCreate, 
    request: Request,
    db: Session = Depends(get_db)
):
    user = require_auth(request, db)
    return crud.create_job(db=db, job=job, creator_id=str(user.id))

@app.put("/api/jobs/{job_id}", response_model=schemas.Job)
def update_job(
    job_id: int,
    job_update: schemas.JobUpdate,
    request: Request,
    db: Session = Depends(get_db)
):
    user = require_auth(request, db)
    job = crud.update_job(db, job_id=job_id, job_update=job_update)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: int, request: Request, db: Session = Depends(get_db)):
    user = require_auth(request, db)
    job = crud.delete_job(db, job_id=job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"message": "Job deleted successfully"}

# Course API routes
@app.get("/api/courses", response_model=List[schemas.Course])
def read_courses(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = Query(None),
    level: Optional[str] = Query(None),
    is_free: Optional[bool] = Query(None),
    db: Session = Depends(get_db)
):
    return crud.get_courses(db, skip=skip, limit=limit, category=category,
                           level=level, is_free=is_free)

@app.get("/api/courses/{course_id}", response_model=schemas.Course)
def read_course(course_id: int, db: Session = Depends(get_db)):
    course = crud.get_course(db, course_id=course_id)
    if course is None:
        raise HTTPException(status_code=404, detail="Course not found")
    return course

@app.post("/api/courses", response_model=schemas.Course)
def create_course(
    course: schemas.CourseCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    user = require_auth(request, db)
    return crud.create_course(db=db, course=course, instructor_id=str(user.id))

# Content API routes
@app.get("/api/content", response_model=List[schemas.Content])
def read_content(
    skip: int = 0,
    limit: int = 100,
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    return crud.get_content(db, skip=skip, limit=limit, content_type=type,
                           category=category)

@app.get("/api/content/{content_id}", response_model=schemas.Content)
def read_content_item(content_id: int, db: Session = Depends(get_db)):
    content = crud.get_content_item(db, content_id=content_id)
    if content is None:
        raise HTTPException(status_code=404, detail="Content not found")
    # Increment views
    crud.increment_content_views(db, content_id=content_id)
    return content

@app.post("/api/content", response_model=schemas.Content)
def create_content(
    content: schemas.ContentCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    user = require_auth(request, db)
    return crud.create_content(db=db, content=content, author_id=str(user.id))

@app.post("/api/content/{content_id}/like")
def like_content(content_id: int, request: Request, db: Session = Depends(get_db)):
    user = require_auth(request, db)
    content = crud.increment_content_likes(db, content_id=content_id)
    if content is None:
        raise HTTPException(status_code=404, detail="Content not found")
    return {"message": "Content liked successfully"}

# Event API routes
@app.get("/api/events", response_model=List[schemas.Event])
def read_events(
    skip: int = 0,
    limit: int = 100,
    type: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    return crud.get_events(db, skip=skip, limit=limit, event_type=type)

@app.get("/api/events/{event_id}", response_model=schemas.Event)
def read_event(event_id: int, db: Session = Depends(get_db)):
    event = crud.get_event(db, event_id=event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event

@app.post("/api/events", response_model=schemas.Event)
def create_event(
    event: schemas.EventCreate,
    request: Request,
    db: Session = Depends(get_db)
):
    user = require_auth(request, db)
    return crud.create_event(db=db, event=event, creator_id=str(user.id))

# News API routes
@app.get("/api/news", response_model=List[schemas.News])
def read_news(
    skip: int = 0,
    limit: int = 100,
    category: Optional[str] = Query(None),
    db: Session = Depends(get_db)
):
    return crud.get_news(db, skip=skip, limit=limit, category=category)

@app.get("/api/news/{news_id}", response_model=schemas.News)
def read_news_item(news_id: int, db: Session = Depends(get_db)):
    news = crud.get_news_item(db, news_id=news_id)
    if news is None:
        raise HTTPException(status_code=404, detail="News not found")
    # Increment views
    crud.increment_news_views(db, news_id=news_id)
    return news

@app.post("/api/news", response_model=schemas.News)
def create_news(news: schemas.NewsCreate, db: Session = Depends(get_db)):
    return crud.create_news(db=db, news=news)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)