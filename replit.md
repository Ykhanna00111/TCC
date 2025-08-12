# CyberInfoSec Platform

## Overview
A comprehensive cybersecurity platform built with Python FastAPI that serves as a unified hub for the cybersecurity community. The platform integrates job listings, educational courses, content publishing, event management, and news aggregation in one cohesive interface.

## Project Architecture
- **Backend**: Node.js Express server with TypeScript
- **Frontend**: React.js with TypeScript and Vite
- **Database**: PostgreSQL with Drizzle ORM for live data tracking
- **Styling**: Tailwind CSS with shadcn/ui components and cybersecurity dark theme
- **Authentication**: Session-based auth with role-based access control
- **Routing**: Wouter for client-side navigation
- **Data Management**: Real-time content and user tracking with user-specific filtering

## Core Features
1. **Job Board**: Cybersecurity job listings with filtering and search
2. **Course Platform**: Free and paid courses with instructor management
3. **Content Publishing**: Blogs, writeups, walkthroughs, tutorials, and video content
4. **Event Management**: CTFs, hackathons, conferences, bug bounties
5. **News Aggregation**: Latest cybersecurity news and alerts
6. **User Dashboard**: Centralized management interface with role-based features
7. **Profile Analytics**: User tracking for enrollments/completions, creator analytics for content performance

## Recent Changes
- **Jan 12, 2025**: Migrated from hardcoded data to live PostgreSQL database tracking for all content and user statistics
- **Jan 12, 2025**: Added platform statistics API endpoint (/api/platform/stats) for real-time metrics
- **Jan 12, 2025**: Updated user and creator dashboards to display live counts from database
- **Jan 12, 2025**: Implemented user-specific content filtering based on actual ownership (posterId, instructorId, organizerId, authorId)
- **Jan 12, 2025**: Enhanced "My Content" page to show only content created by the logged-in user
- **Jan 11, 2025**: Made Creator Dashboard the main landing page and default dashboard for all users
- **Jan 11, 2025**: Added Creator Profile & Actions section with comprehensive filtering options for jobs, courses, content, and events
- **Jan 11, 2025**: Updated routing structure to make creator dashboard accessible at "/" and "/dashboard"
- **Jan 11, 2025**: Removed back button from creator dashboard as it's now the main page
- **Jan 11, 2025**: Fixed user profile navigation to return to main dashboard ("/dashboard")
- **Jan 6, 2025**: Removed "Share Your Knowledge" section from user dashboard and added simple "Content" preview section
- **Jan 6, 2025**: Updated creator dashboard with organized creation options for jobs, events, courses, content, and updates
- **Jan 6, 2025**: Created content viewing page for users to browse blogs, writeups, walkthroughs by creators
- **Jan 6, 2025**: Built user profile page with enrollment tracking, completions, wishlist, and completion statistics
- **Jan 6, 2025**: Implemented creator profile page with content analytics including views, likes, and performance metrics
- **Jan 6, 2025**: Added profile links to header component with role-based routing to correct profile page
- **Jan 6, 2025**: Updated user dashboard to remove navigation tabs and focus on content preview sections
- **Jan 6, 2025**: Added Events & CTFs preview section to maintain 4-column layout
- **Jan 6, 2025**: Restored platform statistics section with community metrics
- **Jan 6, 2025**: Implemented consistent "Cyber" (white) and "InfoSec" (green) branding throughout UI
- **Jan 6, 2025**: Replaced shield icon with company logo in welcome section

## Current Status
The platform now features a clean, minimal login-first approach with:

### Security Features
- Clean login page that hides all content until successful authentication
- Email/password authentication with session management
- Role-based access control (User vs Creator accounts)
- Protected API endpoints requiring proper authentication

### User Experience
- Minimal login page showing only company logo and login form
- Animated logo with smooth Y-axis rotation maintaining readable orientation
- Comprehensive dashboard revealed after successful authentication
- Role-based features and content management for creators

### Account Types
1. **User Account**: Browse jobs, courses, events, content, and news
2. **Creator Account**: Publish jobs, create courses, organize events, share content

Each user is uniquely identified and can only access features appropriate to their role.

## Authentication System
- Simple session-based authentication for development
- No complex OAuth dependencies
- Demo user access for testing all features
- Can be extended with proper user management in production

## User Preferences
- Platform name: "CyberInfoSec" with "Cyber" in white and "InfoSec" in neon green
- Dark cybersecurity theme with green accent colors
- Focus on community-driven content and professional job opportunities
- Emphasis on practical cybersecurity education and events
- User dashboard should prioritize content preview sections over navigation tabs
- Maintain platform statistics section for community engagement metrics