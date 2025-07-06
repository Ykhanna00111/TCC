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
- **Jul 5, 2025**: Removed all unnecessary mock content and sample data
- **Jul 5, 2025**: Implemented dual login system with separate User and Creator roles
- **Jul 5, 2025**: Created separate dashboards for Users and Content Creators
- **Jul 5, 2025**: Updated authentication system with role-based access control
- **Jul 5, 2025**: Platform now starts with clean slate - no mock content

## Current Status
The platform has two distinct login types:
1. **User Login**: Access platform content, browse jobs, courses, events, and news
2. **Creator Login**: Publish content, post jobs, create courses, organize events

Both dashboards are completely separated with role-based authentication. The platform starts empty, allowing creators to add authentic content.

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