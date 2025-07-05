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
- **Jul 5, 2025**: Fixed PostgreSQL authentication errors by switching to in-memory storage
- **Jul 5, 2025**: Replaced DatabaseStorage with MemStorage to eliminate database dependencies  
- **Jul 5, 2025**: Updated session management to use MemoryStore instead of PostgreSQL
- **Jul 5, 2025**: Node.js/React frontend now running successfully on port 5000
- **Jul 5, 2025**: All API endpoints functional with sample cybersecurity data

## Current Status
The Node.js/React version is running on port 5000 with full functionality. Authentication system and data storage work completely independently without database connections.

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