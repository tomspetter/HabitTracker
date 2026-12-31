# ChainOfDots Documentation

Welcome to the ChainOfDots documentation directory. This folder contains all technical documentation, configuration examples, and implementation guides.

## Documentation Files

### Core Documentation

- **[SECURITY.md](SECURITY.md)** - Comprehensive security documentation
  - Security features implemented
  - GDPR/PIPEDA compliance details
  - Deployment considerations
  - Input validation and attack prevention
  - Email security features
  - Rate limits and known limitations

- **[QUICK_REFERENCE.md](QUICK_REFERENCE.md)** - Settings, commands and fixes
  - Database setup and backups
  - Updating your copy
  - Building the app after a change
  - Reminder and unused account jobs
  - Common problems

### Implementation Guides

- **[COOKIE-CONSENT.md](COOKIE-CONSENT.md)** - Cookie consent implementation
  - GDPR/PIPEDA cookie consent requirements
  - Implementation details
  - Maintenance during redesigns
  - Which cookies are used

### Configuration Examples

- **[.env.example](.env.example)** - Environment variables template
  - Database credentials format
  - Encryption key setup
  - For command line use. The app itself reads server settings, not this file

- **[.htaccess.example](.htaccess.example)** - Apache environment configuration
  - SetEnv directives for Apache servers
  - Encryption key configuration
  - Database credentials
  - Who can open the accounts page
  - The app's security rules

## Quick Links

### For Developers

- [Main README](../README.md) - Project overview and features
- [CHANGELOG.md](../CHANGELOG.md) - What changed in each version
- [CLAUDE.md](../CLAUDE.md) - How the code fits together, and what is easy to break
- [SECURITY.md](SECURITY.md) - Security implementation details
- [QUICK_REFERENCE.md](QUICK_REFERENCE.md) - Settings and commands

### For Self-Hosters

1. Start with [QUICK_REFERENCE.md](QUICK_REFERENCE.md)
2. Use [.htaccess.example](.htaccess.example) or [.env.example](.env.example) for configuration
3. Review [SECURITY.md](SECURITY.md) for production deployment

### For Privacy Compliance

- [SECURITY.md - GDPR & PIPEDA Compliance](SECURITY.md#gdpr--pipeda-compliance)
- [COOKIE-CONSENT.md](COOKIE-CONSENT.md)
- [Privacy Policy](../privacy.html) (live page)
- [Terms of Service](../terms.html) (live page)

## File Organization

```
docs/
├── README.md              # This file - documentation index
├── SECURITY.md            # Security & privacy documentation
├── COOKIE-CONSENT.md      # Cookie consent implementation guide
├── QUICK_REFERENCE.md     # Settings, commands and fixes
├── screenshots/           # Pictures for the main README
├── .env.example           # Environment variables template
└── .htaccess.example      # Apache configuration example
```

## Need Help?

- **Security Issues**: See [SECURITY.md](SECURITY.md) for vulnerability reporting
- **Setup Issues**: Check [QUICK_REFERENCE.md](QUICK_REFERENCE.md)
- **Privacy Questions**: Review [SECURITY.md - GDPR & PIPEDA](SECURITY.md#gdpr--pipeda-compliance)
- **General Questions**: Open an issue on GitHub
