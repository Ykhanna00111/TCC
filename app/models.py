from sqlalchemy import Boolean, Column, Integer, String, DateTime, Text, ForeignKey, Numeric
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from datetime import datetime

Base = declarative_base()

class User(Base):
    __tablename__ = "users"
    
    id = Column(String, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    first_name = Column(String)
    last_name = Column(String)
    profile_image_url = Column(String)
    role = Column(String, default="user")  # user, instructor, admin
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    # Relationships
    jobs = relationship("Job", back_populates="creator")
    courses = relationship("Course", back_populates="instructor")
    content = relationship("Content", back_populates="author")
    events = relationship("Event", back_populates="creator")

class Job(Base):
    __tablename__ = "jobs"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    company = Column(String, nullable=False)
    location = Column(String, nullable=False)
    salary = Column(String)
    type = Column(String, nullable=False)  # full-time, part-time, contract, remote
    level = Column(String, nullable=False)  # entry, mid, senior
    description = Column(Text, nullable=False)
    requirements = Column(Text, nullable=False)
    company_logo = Column(String)
    is_active = Column(Boolean, default=True)
    creator_id = Column(String, ForeignKey("users.id"))
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    creator = relationship("User", back_populates="jobs")

class Course(Base):
    __tablename__ = "courses"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    instructor_id = Column(String, ForeignKey("users.id"))
    price = Column(Numeric(10, 2))
    is_free = Column(Boolean, default=False)
    duration = Column(Integer)  # in hours
    level = Column(String, nullable=False)  # beginner, intermediate, advanced
    category = Column(String, nullable=False)
    image_url = Column(String)
    rating = Column(Numeric(3, 2))
    enrollment_count = Column(Integer, default=0)
    is_published = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    instructor = relationship("User", back_populates="courses")

class Content(Base):
    __tablename__ = "content"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    author_id = Column(String, ForeignKey("users.id"))
    type = Column(String, nullable=False)  # writeup, tutorial, video, tool
    category = Column(String, nullable=False)
    content = Column(Text)  # full content/body
    image_url = Column(String)
    video_url = Column(String)
    views = Column(Integer, default=0)
    likes = Column(Integer, default=0)
    is_published = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    author = relationship("User", back_populates="content")

class Event(Base):
    __tablename__ = "events"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    type = Column(String, nullable=False)  # hackathon, ctf, bug-bounty, conference
    location = Column(String)  # can be virtual
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=False)
    prize_pool = Column(String)
    registration_url = Column(String)
    image_url = Column(String)
    participant_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    creator_id = Column(String, ForeignKey("users.id"))
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())
    
    creator = relationship("User", back_populates="events")

class News(Base):
    __tablename__ = "news"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=False)
    content = Column(Text, nullable=False)
    category = Column(String, nullable=False)  # breaking, tech, policy, research, alert
    image_url = Column(String)
    author = Column(String)
    source_url = Column(String)
    is_breaking = Column(Boolean, default=False)
    views = Column(Integer, default=0)
    is_published = Column(Boolean, default=True)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, default=func.now(), onupdate=func.now())