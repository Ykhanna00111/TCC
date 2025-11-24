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

---

## Meta Infinium Branding Integration Plan

### Executive Summary
TheCyberConnect is a product of **Meta Infinium**, an AI & Cybersecurity-driven tech company. This plan ensures complete brand alignment, SEO optimization, and legal compliance while maintaining TheCyberConnect's distinct product identity.

### 1. Brand Attribution Strategy

#### Primary Tagline
**"Powered by Meta Infinium"** - Used in header for immediate brand recognition

#### Secondary Taglines
- Footer: "A Meta Infinium Product"
- About page: "Proudly developed and maintained by Meta Infinium"
- Legal pages: "© [Year] Meta Infinium. All rights reserved."

#### Placement Guidelines
- **Header**: Tagline below TheCyberConnect logo (visible on all pages)
- **Footer**: Prominent attribution in brand section with link to Meta Infinium website
- **About Page**: Dedicated "About Meta Infinium" section explaining parent company
- **Landing/Hero Section**: Subtle mention in platform description
- **Legal Pages**: Company name and attribution in copyright notices

### 2. Structural Guidelines

#### Required Sections

**A. Header Section**
- TheCyberConnect logo and name (primary)
- Meta Infinium tagline: "Powered by Meta Infinium"
- Navigation links
- User authentication controls

**B. Footer Section**
- TheCyberConnect brand description
- Meta Infinium attribution: "A Meta Infinium Product"
- Link to Meta Infinium website (www.metainfinium.com)
- Social media links (LinkedIn, Instagram, Email)
- Quick navigation links
- Legal links (Privacy Policy, Terms of Service)
- Copyright notice: "© [Year] Meta Infinium. All rights reserved."

**C. About Page**
Must include:
1. **About TheCyberConnect** - Product mission and features
2. **About Meta Infinium** - Parent company overview
   - Company description
   - Core expertise (AI & Cybersecurity)
   - Link to main website
   - Vision and values
3. **Contact Information** - All Meta Infinium channels
4. **Why Trust Us** - Credibility through parent company association

**D. Legal Pages**
- Privacy Policy (Meta Infinium branded)
- Terms of Service (Meta Infinium branded)
- Both should reference Meta Infinium as the operating company

### 3. Metadata & SEO Strategy

#### Meta Tags (index.html)
```html
<!-- Primary Meta Tags -->
<title>TheCyberConnect - Cybersecurity Platform | Powered by Meta Infinium</title>
<meta name="title" content="TheCyberConnect - Cybersecurity Platform | Powered by Meta Infinium">
<meta name="description" content="TheCyberConnect by Meta Infinium is your comprehensive cybersecurity platform for jobs, courses, content, and events. Join thousands of security professionals.">
<meta name="keywords" content="cybersecurity, Meta Infinium, cyber security jobs, security courses, CTF, infosec, TheCyberConnect">
<meta name="author" content="Meta Infinium">
<meta name="publisher" content="Meta Infinium">

<!-- Open Graph / Facebook -->
<meta property="og:type" content="website">
<meta property="og:site_name" content="TheCyberConnect">
<meta property="og:title" content="TheCyberConnect - Cybersecurity Platform | Powered by Meta Infinium">
<meta property="og:description" content="Your comprehensive cybersecurity platform for jobs, courses, content, and events. Powered by Meta Infinium.">

<!-- Twitter -->
<meta property="twitter:card" content="summary_large_image">
<meta property="twitter:title" content="TheCyberConnect - Cybersecurity Platform | Powered by Meta Infinium">
<meta property="twitter:description" content="Your comprehensive cybersecurity platform for jobs, courses, content, and events. Powered by Meta Infinium.">
```

#### Schema Markup (JSON-LD)
```json
{
  "@context": "https://schema.org",
  "@type": "WebApplication",
  "name": "TheCyberConnect",
  "url": "https://thecyberconnect.replit.app",
  "description": "Comprehensive cybersecurity platform for jobs, courses, content, and events",
  "applicationCategory": "EducationalApplication",
  "operatingSystem": "Web",
  "provider": {
    "@type": "Organization",
    "name": "Meta Infinium",
    "url": "https://www.metainfinium.com",
    "description": "AI & Cybersecurity-driven technology company",
    "sameAs": [
      "https://www.linkedin.com/company/meta-infinium/",
      "https://www.instagram.com/metainfinium/"
    ]
  },
  "author": {
    "@type": "Organization",
    "name": "Meta Infinium"
  }
}
```

### 4. Legal & Support Alignment

#### Unified Elements
- **Privacy Policy**: Meta Infinium as data controller
- **Terms of Service**: Meta Infinium as service provider
- **Copyright**: "© 2025 Meta Infinium. All rights reserved."
- **Contact Email**: metainfinium@gmail.com
- **Company Website**: www.metainfinium.com

#### Legal Footer Text
```
© 2025 Meta Infinium. All rights reserved.
TheCyberConnect is a product of Meta Infinium.
```

### 5. Cross-Linking Strategy

#### From TheCyberConnect to Meta Infinium
1. **Header tagline** → Links to www.metainfinium.com
2. **Footer attribution** → Links to www.metainfinium.com
3. **About page** → Multiple references with links
4. **Legal pages** → Company name links to main site

#### Benefits
- **SEO**: Improved domain authority through strategic internal/external linking
- **Trust**: Association with established parent company
- **Credibility**: Professional brand presence
- **User Journey**: Clear path to learn more about parent company
- **Brand Discovery**: Users can explore Meta Infinium's other products

### 6. Sample Content

#### Header Tagline
```
Powered by Meta Infinium
```

#### Footer Attribution
```
A Meta Infinium Product
Empowering the cybersecurity community through innovation
```

#### About the Company Section (for About page)
```markdown
## About Meta Infinium

Meta Infinium is a cutting-edge technology company specializing in AI and Cybersecurity solutions. We're dedicated to building innovative platforms that empower professionals and organizations to stay ahead in the ever-evolving digital landscape.

**Our Mission**: To create intelligent, secure, and scalable technology solutions that transform how people learn, work, and protect themselves in the digital world.

**Core Expertise**:
- Artificial Intelligence & Machine Learning
- Cybersecurity Solutions & Threat Intelligence
- Educational Technology Platforms
- Community-Driven Innovation

**Why Meta Infinium?**
With deep expertise in both AI and cybersecurity, Meta Infinium combines technical excellence with user-centric design. TheCyberConnect represents our commitment to building the most comprehensive cybersecurity community platform, where professionals can grow their skills, find opportunities, and stay connected.

Visit us at [www.metainfinium.com](https://www.metainfinium.com) to learn more about our products and services.
```

### 7. Branding Consistency Checklist

Use this checklist to ensure all branding elements are properly implemented:

#### Visual Branding
- [ ] Meta Infinium tagline appears in header on all pages
- [ ] Footer contains "A Meta Infinium Product" attribution
- [ ] About page has dedicated Meta Infinium section
- [ ] All Meta Infinium links use correct URL (www.metainfinium.com)
- [ ] Social media icons link to correct Meta Infinium profiles

#### Metadata & SEO
- [ ] Page title includes "Powered by Meta Infinium"
- [ ] Meta description mentions Meta Infinium
- [ ] Author meta tag set to "Meta Infinium"
- [ ] Publisher meta tag set to "Meta Infinium"
- [ ] OpenGraph tags properly configured
- [ ] Twitter Card tags properly configured
- [ ] Schema.org JSON-LD markup implemented
- [ ] Canonical URLs properly set

#### Legal & Copyright
- [ ] Privacy Policy references Meta Infinium as data controller
- [ ] Terms of Service references Meta Infinium as service provider
- [ ] Copyright notice: "© 2025 Meta Infinium"
- [ ] Footer contains complete copyright information
- [ ] All legal pages accessible and properly linked

#### Cross-Linking
- [ ] Header tagline links to Meta Infinium website
- [ ] Footer attribution links to Meta Infinium website
- [ ] About page contains multiple Meta Infinium references with links
- [ ] Contact information includes all Meta Infinium channels
- [ ] Social media links properly configured (LinkedIn, Instagram, Email)

#### Content Consistency
- [ ] Company name consistently spelled as "Meta Infinium" (two words, capitalized)
- [ ] Product name consistently spelled as "TheCyberConnect" (one word, camel case)
- [ ] Email consistently shown as metainfinium@gmail.com
- [ ] Website consistently shown as www.metainfinium.com
- [ ] All external links open in new tab with rel="noopener noreferrer"

#### Mobile Responsiveness
- [ ] Meta Infinium tagline visible and readable on mobile
- [ ] Footer attribution properly displayed on mobile devices
- [ ] All links functional on touch devices
- [ ] Social media icons appropriately sized for mobile

### 8. Implementation Priority

**Phase 1: Critical (Immediate)**
1. Update Header with Meta Infinium tagline
2. Update Footer with complete attribution
3. Update index.html with SEO metadata
4. Update About page with Meta Infinium section

**Phase 2: Important (Next)**
5. Create/update Privacy Policy page
6. Create/update Terms of Service page
7. Implement Schema.org markup

**Phase 3: Enhancement (Future)**
8. Add Meta Infinium logo/branding elements
9. Create dedicated "Our Company" or "Parent Company" page
10. Implement analytics to track cross-linking effectiveness

### Contact Information
- **Website**: www.metainfinium.com
- **Email**: metainfinium@gmail.com
- **LinkedIn**: https://www.linkedin.com/company/meta-infinium/
- **Instagram**: https://www.instagram.com/metainfinium/

---

*Last Updated: November 24, 2025*