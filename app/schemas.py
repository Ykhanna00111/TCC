from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime
from decimal import Decimal

# User schemas
class UserBase(BaseModel):
    email: Optional[str] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    profile_image_url: Optional[str] = None
    role: str = "user"

class UserCreate(UserBase):
    id: str

class User(UserBase):
    id: str
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# Job schemas
class JobBase(BaseModel):
    title: str
    company: str
    location: str
    salary: Optional[str] = None
    type: str
    level: str
    description: str
    requirements: str
    company_logo: Optional[str] = None
    is_active: bool = True

class JobCreate(JobBase):
    pass

class JobUpdate(BaseModel):
    title: Optional[str] = None
    company: Optional[str] = None
    location: Optional[str] = None
    salary: Optional[str] = None
    type: Optional[str] = None
    level: Optional[str] = None
    description: Optional[str] = None
    requirements: Optional[str] = None
    company_logo: Optional[str] = None
    is_active: Optional[bool] = None

class Job(JobBase):
    id: int
    creator_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# Course schemas
class CourseBase(BaseModel):
    title: str
    description: str
    price: Optional[Decimal] = None
    is_free: bool = False
    duration: Optional[int] = None
    level: str
    category: str
    image_url: Optional[str] = None
    rating: Optional[Decimal] = None
    enrollment_count: int = 0
    is_published: bool = False

class CourseCreate(CourseBase):
    pass

class CourseUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    price: Optional[Decimal] = None
    is_free: Optional[bool] = None
    duration: Optional[int] = None
    level: Optional[str] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    is_published: Optional[bool] = None

class Course(CourseBase):
    id: int
    instructor_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# Content schemas
class ContentBase(BaseModel):
    title: str
    description: str
    type: str
    category: str
    content: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    views: int = 0
    likes: int = 0
    is_published: bool = False

class ContentCreate(ContentBase):
    pass

class ContentUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    type: Optional[str] = None
    category: Optional[str] = None
    content: Optional[str] = None
    image_url: Optional[str] = None
    video_url: Optional[str] = None
    is_published: Optional[bool] = None

class Content(ContentBase):
    id: int
    author_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# Event schemas
class EventBase(BaseModel):
    title: str
    description: str
    type: str
    location: Optional[str] = None
    start_date: datetime
    end_date: datetime
    prize_pool: Optional[str] = None
    registration_url: Optional[str] = None
    image_url: Optional[str] = None
    participant_count: int = 0
    is_active: bool = True

class EventCreate(EventBase):
    pass

class EventUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    type: Optional[str] = None
    location: Optional[str] = None
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    prize_pool: Optional[str] = None
    registration_url: Optional[str] = None
    image_url: Optional[str] = None
    participant_count: Optional[int] = None
    is_active: Optional[bool] = None

class Event(EventBase):
    id: int
    creator_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

# News schemas
class NewsBase(BaseModel):
    title: str
    description: str
    content: str
    category: str
    image_url: Optional[str] = None
    author: Optional[str] = None
    source_url: Optional[str] = None
    is_breaking: bool = False
    views: int = 0
    is_published: bool = True

class NewsCreate(NewsBase):
    pass

class NewsUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    content: Optional[str] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    author: Optional[str] = None
    source_url: Optional[str] = None
    is_breaking: Optional[bool] = None
    is_published: Optional[bool] = None

class News(NewsBase):
    id: int
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True