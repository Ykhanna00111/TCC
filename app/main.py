from fastapi import FastAPI, Depends, HTTPException, status, Request, Query
from fastapi.responses import HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from sqlalchemy.orm import Session
from typing import List, Optional
import os

from . import crud, models, schemas
from .database import SessionLocal, engine, get_db

# Create database tables
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="CyberInfoSec Platform", version="1.0.0")

# Mount static files and templates
app.mount("/static", StaticFiles(directory="static"), name="static")
templates = Jinja2Templates(directory="templates")

# Simple session management (in production, use proper session management)
sessions = {}

def get_current_user(request: Request, db: Session = Depends(get_db)):
    """Mock authentication for development - replace with proper auth in production"""
    session_id = request.cookies.get("session_id")
    if session_id and session_id in sessions:
        user_id = sessions[session_id]
        return crud.get_user(db, user_id)
    return None

def require_auth(request: Request, db: Session = Depends(get_db)):
    """Require authentication"""
    user = get_current_user(request, db)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user

# Root route - serve the main page
@app.get("/", response_class=HTMLResponse)
async def read_root(request: Request, db: Session = Depends(get_db)):
    user = get_current_user(request, db)
    
    # Get recent data for homepage
    jobs = crud.get_jobs(db, limit=6)
    courses = crud.get_courses(db, limit=6)
    content = crud.get_content(db, limit=6)
    events = crud.get_events(db, limit=8)
    news = crud.get_news(db, limit=6)
    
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
    return crud.create_event(db=db, event=event, creator_id=user.id)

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