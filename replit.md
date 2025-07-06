# CyberInfoSec Platform

## Overview
A comprehensive cybersecurity platform built with Python FastAPI that serves as a unified hub for the cybersecurity community. The platform integrates job listings, educational courses, content publishing, event management, and news aggregation in one cohesive interface.

## Project Architecture
- **Backend**: Python FastAPI (converted from Node.js)
- **Frontend**: HTML templates with Jinja2
- **Styling**: Custom CSS with cybersecurity dark theme
- **Storage**: In-memory storage for demo (can be extended to PostgreSQL)
- **Authentication**: Simplified session-based auth for development

## Core Features
1. **Job Board**: Cybersecurity job listings with filtering and search
2. **Course Platform**: Free and paid courses with instructor management
3. **Content Publishing**: Writeups, tutorials, and educational content
4. **Event Management**: CTFs, hackathons, conferences, bug bounties
5. **News Aggregation**: Latest cybersecurity news and alerts
6. **User Dashboard**: Centralized management interface

## Recent Changes
- **Jul 6, 2025**: Implemented secure authentication with username/password login
- **Jul 6, 2025**: Created proper user registration and login system
- **Jul 6, 2025**: Added password hashing and session-based authentication
- **Jul 6, 2025**: Built comprehensive login/signup form with role selection
- **Jul 6, 2025**: Enhanced platform overview section explaining user roles

## Current Status
The platform now features a complete authentication system with:

### Security Features
- Username/password authentication for both user types
- Basic password hashing for security
- Session-based authentication with role verification
- Protected API endpoints requiring proper authentication

### User Experience
- Single login/signup page with role selection (User or Creator)
- Automatic redirection to appropriate dashboard based on role
- Clear platform overview explaining different account types
- Secure logout functionality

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
- Platform name: "CyberInfoSec" (finalized)
- Dark cybersecurity theme with green accent colors
- Focus on community-driven content and professional job opportunities
- Emphasis on practical cybersecurity education and events