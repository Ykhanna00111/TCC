# TheCyberConnect Platform - Replit Documentation

## Project Overview
TheCyberConnect is a comprehensive cybersecurity knowledge platform that empowers professionals to create, share, and discover cutting-edge security content through an innovative digital learning ecosystem.

## Architecture
- **Frontend**: React.js with TypeScript using Vite
- **Backend**: Express.js server with session management 
- **Database**: PostgreSQL with Drizzle ORM
- **Authentication**: Local authentication with bcrypt password hashing
- **UI Framework**: Tailwind CSS with Radix UI components

## Recent Changes
**Date: November 23, 2025**
✓ Updated branding from CyberInfoSec to TheCyberConnect across all pages
✓ Implemented mobile-responsive design with hamburger menu in header
✓ Added responsive logo sizing (40px mobile, 48px header desktop; 40px mobile, 52px login desktop)
✓ Optimized login page for mobile devices with responsive spacing
✓ Made all dashboard pages mobile-friendly with proper grid layouts
✓ Footer already had proper responsive classes

**Deferred Feature: Email OTP Verification**
- User requested email OTP verification for signup to prevent fake profiles
- SendGrid integration was proposed but dismissed by user
- Implementation deferred pending decision on email provider
- Options: (1) User provides SendGrid API key, or (2) Implement development mode with console logging
- Note for future: Search for "sendgrid" or "OTP" integration when ready to implement

**Date: August 20, 2025**
✓ Fixed DATABASE_URL environment variable issue that was causing signup/signin failures
✓ Created PostgreSQL database with proper environment variable configuration
✓ Successfully pushed database schema using `npm run db:push`
✓ Verified authentication endpoints work correctly
✓ Tested both user registration and login functionality
✓ Implemented comprehensive News & Announcements system with database schema, API routes, and admin management interface
✓ Added logout button to admin dashboard for proper session management
✓ Created flexible announcement targeting system (all users, creators, specific groups)
✓ Built announcement management page with full CRUD operations and analytics tracking

**Date: August 21, 2025**
✓ Fixed logout redirect issue - now properly redirects to login page (/) instead of showing 404
✓ Created standalone News page (/news) accessible from main navigation
✓ Added News link to header navigation menu
✓ Simplified profile news sections to link to standalone News page
✓ Created content detail page with proper routing for viewing individual content items
✓ Fixed user announcements API endpoint and improved error handling

## Database Setup Issue Resolution

### Problem
When remixing this app, signup and signin functionality fails with the error:
```
Database not initialized. Check DATABASE_URL environment variable.
```

### Root Cause
- PostgreSQL environment variables (DATABASE_URL, PGHOST, PGUSER, etc.) were empty
- The database connection in `server/db.ts` requires DATABASE_URL to be set
- Without proper database connection, authentication routes fail

### Solution
1. Run `create_postgresql_database_tool` to provision a new PostgreSQL database
2. Restart the workflow to pick up new environment variables
3. Run `npm run db:push` to sync the database schema
4. Verify authentication endpoints work with test requests

### Prevention for Future Remixes
This issue occurs because environment variables are not automatically copied when remixing. The solution is documented in this file and should be the first step when setting up a remixed version.

## Authentication System
- Uses local authentication with email/username and password
- Passwords are hashed using bcrypt with 12 salt rounds
- Session management through Express sessions
- Role-based access control (user, creator, admin)
- Auto-login after successful registration

## Key Files
- `server/db.ts` - Database connection configuration
- `server/storage.ts` - Database operations and user management
- `server/routes.ts` - API routes including auth endpoints
- `shared/schema.ts` - Database schema definitions
- `client/src/pages/login.tsx` - Login/register UI
- `client/src/hooks/useAuth.ts` - Authentication state management

## User Preferences
- User prefers clear, non-technical explanations
- Focus on practical solutions over technical details
- Document solutions for easy reference in future remixes

## Commands
- `npm run dev` - Start development server
- `npm run db:push` - Push schema changes to database
- `npm run db:push --force` - Force push if data loss warning appears

## Environment Variables Required
- DATABASE_URL - PostgreSQL connection string
- PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE - Individual PostgreSQL connection parameters