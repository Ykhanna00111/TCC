from sqlalchemy.orm import Session
from sqlalchemy import and_, desc, or_
from typing import List, Optional
from . import models, schemas
from datetime import datetime

# User CRUD operations
def get_user(db: Session, user_id: str):
    return db.query(models.User).filter(models.User.id == user_id).first()

def get_user_by_email(db: Session, email: str):
    return db.query(models.User).filter(models.User.email == email).first()

def create_user(db: Session, user: schemas.UserCreate):
    db_user = models.User(**user.dict())
    db.add(db_user)
    db.commit()
    db.refresh(db_user)
    return db_user

def update_user(db: Session, user_id: str, user_update: schemas.UserBase):
    db_user = db.query(models.User).filter(models.User.id == user_id).first()
    if db_user:
        update_data = user_update.dict(exclude_unset=True)
        update_data['updated_at'] = datetime.utcnow()
        db.query(models.User).filter(models.User.id == user_id).update(update_data)
        db.commit()
        db.refresh(db_user)
    return db_user

# Job CRUD operations
def get_jobs(db: Session, skip: int = 0, limit: int = 100, 
             location: Optional[str] = None, job_type: Optional[str] = None, 
             level: Optional[str] = None, search: Optional[str] = None):
    query = db.query(models.Job).filter(models.Job.is_active == True)
    
    if location and location != "all":
        query = query.filter(models.Job.location.ilike(f"%{location}%"))
    if job_type:
        query = query.filter(models.Job.type == job_type)
    if level:
        query = query.filter(models.Job.level == level)
    if search:
        query = query.filter(
            or_(
                models.Job.title.ilike(f"%{search}%"),
                models.Job.company.ilike(f"%{search}%"),
                models.Job.description.ilike(f"%{search}%")
            )
        )
    
    return query.order_by(desc(models.Job.created_at)).offset(skip).limit(limit).all()

def get_job(db: Session, job_id: int):
    return db.query(models.Job).filter(models.Job.id == job_id).first()

def create_job(db: Session, job: schemas.JobCreate, creator_id: str):
    db_job = models.Job(**job.dict(), creator_id=creator_id)
    db.add(db_job)
    db.commit()
    db.refresh(db_job)
    return db_job

def update_job(db: Session, job_id: int, job_update: schemas.JobUpdate):
    db_job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if db_job:
        update_data = job_update.dict(exclude_unset=True)
        update_data['updated_at'] = datetime.utcnow()
        db.query(models.Job).filter(models.Job.id == job_id).update(update_data)
        db.commit()
        db.refresh(db_job)
    return db_job

def delete_job(db: Session, job_id: int):
    db.query(models.Job).filter(models.Job.id == job_id).update({'is_active': False})
    db.commit()
    return db.query(models.Job).filter(models.Job.id == job_id).first()

# Course CRUD operations
def get_courses(db: Session, skip: int = 0, limit: int = 100,
                category: Optional[str] = None, level: Optional[str] = None,
                is_free: Optional[bool] = None):
    query = db.query(models.Course).filter(models.Course.is_published == True)
    
    if category:
        query = query.filter(models.Course.category == category)
    if level:
        query = query.filter(models.Course.level == level)
    if is_free is not None:
        query = query.filter(models.Course.is_free == is_free)
    
    return query.order_by(desc(models.Course.created_at)).offset(skip).limit(limit).all()

def get_course(db: Session, course_id: int):
    return db.query(models.Course).filter(models.Course.id == course_id).first()

def create_course(db: Session, course: schemas.CourseCreate, instructor_id: str):
    db_course = models.Course(**course.dict(), instructor_id=instructor_id)
    db.add(db_course)
    db.commit()
    db.refresh(db_course)
    return db_course

def update_course(db: Session, course_id: int, course_update: schemas.CourseUpdate):
    db_course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if db_course:
        for key, value in course_update.dict(exclude_unset=True).items():
            setattr(db_course, key, value)
        db_course.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(db_course)
    return db_course

def delete_course(db: Session, course_id: int):
    db_course = db.query(models.Course).filter(models.Course.id == course_id).first()
    if db_course:
        db_course.is_published = False
        db.commit()
    return db_course

# Content CRUD operations
def get_content(db: Session, skip: int = 0, limit: int = 100,
                content_type: Optional[str] = None, category: Optional[str] = None):
    query = db.query(models.Content).filter(models.Content.is_published == True)
    
    if content_type:
        query = query.filter(models.Content.type == content_type)
    if category:
        query = query.filter(models.Content.category == category)
    
    return query.order_by(desc(models.Content.created_at)).offset(skip).limit(limit).all()

def get_content_item(db: Session, content_id: int):
    return db.query(models.Content).filter(models.Content.id == content_id).first()

def create_content(db: Session, content: schemas.ContentCreate, author_id: str):
    db_content = models.Content(**content.dict(), author_id=author_id)
    db.add(db_content)
    db.commit()
    db.refresh(db_content)
    return db_content

def update_content(db: Session, content_id: int, content_update: schemas.ContentUpdate):
    db_content = db.query(models.Content).filter(models.Content.id == content_id).first()
    if db_content:
        for key, value in content_update.dict(exclude_unset=True).items():
            setattr(db_content, key, value)
        db_content.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(db_content)
    return db_content

def increment_content_views(db: Session, content_id: int):
    db_content = db.query(models.Content).filter(models.Content.id == content_id).first()
    if db_content:
        db_content.views += 1
        db.commit()
    return db_content

def increment_content_likes(db: Session, content_id: int):
    db_content = db.query(models.Content).filter(models.Content.id == content_id).first()
    if db_content:
        db_content.likes += 1
        db.commit()
    return db_content

# Event CRUD operations
def get_events(db: Session, skip: int = 0, limit: int = 100,
               event_type: Optional[str] = None):
    query = db.query(models.Event).filter(models.Event.is_active == True)
    
    if event_type:
        query = query.filter(models.Event.type == event_type)
    
    return query.order_by(models.Event.start_date).offset(skip).limit(limit).all()

def get_event(db: Session, event_id: int):
    return db.query(models.Event).filter(models.Event.id == event_id).first()

def create_event(db: Session, event: schemas.EventCreate, creator_id: str):
    db_event = models.Event(**event.dict(), creator_id=creator_id)
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event

def update_event(db: Session, event_id: int, event_update: schemas.EventUpdate):
    db_event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if db_event:
        for key, value in event_update.dict(exclude_unset=True).items():
            setattr(db_event, key, value)
        db_event.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(db_event)
    return db_event

def delete_event(db: Session, event_id: int):
    db_event = db.query(models.Event).filter(models.Event.id == event_id).first()
    if db_event:
        db_event.is_active = False
        db.commit()
    return db_event

# News CRUD operations
def get_news(db: Session, skip: int = 0, limit: int = 100,
             category: Optional[str] = None):
    query = db.query(models.News).filter(models.News.is_published == True)
    
    if category:
        query = query.filter(models.News.category == category)
    
    return query.order_by(desc(models.News.created_at)).offset(skip).limit(limit).all()

def get_news_item(db: Session, news_id: int):
    return db.query(models.News).filter(models.News.id == news_id).first()

def create_news(db: Session, news: schemas.NewsCreate):
    db_news = models.News(**news.dict())
    db.add(db_news)
    db.commit()
    db.refresh(db_news)
    return db_news

def update_news(db: Session, news_id: int, news_update: schemas.NewsUpdate):
    db_news = db.query(models.News).filter(models.News.id == news_id).first()
    if db_news:
        for key, value in news_update.dict(exclude_unset=True).items():
            setattr(db_news, key, value)
        db_news.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(db_news)
    return db_news

def increment_news_views(db: Session, news_id: int):
    db_news = db.query(models.News).filter(models.News.id == news_id).first()
    if db_news:
        db_news.views += 1
        db.commit()
    return db_news