/**
 * ============================================================================
 * COOKIE CONSENT BANNER - DO NOT DELETE DURING REDESIGNS
 * ============================================================================
 *
 * Purpose: GDPR/PIPEDA cookie consent implementation
 * Created: 2025-10-31
 *
 * This file handles:
 * - Cookie consent banner display
 * - User consent storage (localStorage)
 * - Umami analytics opt-in/opt-out
 * - Session cookie notice
 *
 * Analytics is opt-in: pages must NOT include the Umami script tag themselves.
 * This file adds it, and only after someone accepts.
 *
 * There are two identical copies, because the website and the app are served
 * from separate folders: /app-init.js and /app/app-init.js. Change both.
 *
 * Required by: GDPR (EU), PIPEDA (Canada), privacy best practices
 *
 * ============================================================================
 */

(function() {
    'use strict';

    // Configuration
    const CONSENT_KEY = 'chainofdots_cookie_consent';
    const ANALYTICS_KEY = 'chainofdots_analytics_consent';
    const UMAMI_SRC = 'https://cloud.umami.is/script.js';
    const UMAMI_WEBSITE_ID = 'ee7b1e6e-fe20-470d-ba68-9f16c7309254';

    /**
     * Check if user has already given consent
     */
    function hasConsent() {
        return localStorage.getItem(CONSENT_KEY) !== null;
    }

    /**
     * Check if analytics is enabled
     */
    function hasAnalyticsConsent() {
        return localStorage.getItem(ANALYTICS_KEY) === 'true';
    }

    /**
     * Save consent preferences
     */
    function saveConsent(acceptAnalytics) {
        localStorage.setItem(CONSENT_KEY, 'true');
        localStorage.setItem(ANALYTICS_KEY, acceptAnalytics ? 'true' : 'false');

        if (acceptAnalytics) {
            loadAnalytics();
        }
    }

    /**
     * Create and show cookie consent banner
     */
    function showConsentBanner() {
        // Don't show if already consented
        if (hasConsent()) {
            return;
        }

        // Create banner HTML
        const banner = document.createElement('div');
        banner.id = 'cookie-consent-banner';
        banner.innerHTML = `
            <div style="
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                background: #161b22;
                border-top: 1px solid #30363d;
                color: #c9d1d9;
                padding: 16px 20px;
                box-shadow: 0 -4px 12px rgba(0,0,0,0.3);
                z-index: 999999;
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            ">
                <div style="max-width: 1200px; margin: 0 auto;">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 20px; flex-wrap: wrap;">
                        <div style="flex: 1; min-width: 300px;">
                            <h3 style="margin: 0 0 8px 0; font-size: 16px; font-weight: 600; color: #ffffff;">
                                🍪 Cookie Notice
                            </h3>
                            <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #8b949e;">
                                This site uses cookies for login sessions and privacy-focused analytics (Umami).
                                <strong style="color: #c9d1d9;">Session cookies are required</strong> for the app to work.
                                Analytics help us improve but are optional.
                            </p>
                        </div>
                        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                            <button id="cookie-accept-all" style="
                                background: #238636;
                                color: #ffffff;
                                border: none;
                                padding: 10px 20px;
                                border-radius: 6px;
                                font-weight: 600;
                                cursor: pointer;
                                font-size: 14px;
                                transition: background 0.2s;
                            ">
                                Accept All
                            </button>
                            <button id="cookie-essential-only" style="
                                background: #21262d;
                                color: #c9d1d9;
                                border: 1px solid #30363d;
                                padding: 10px 20px;
                                border-radius: 6px;
                                font-weight: 600;
                                cursor: pointer;
                                font-size: 14px;
                                transition: background 0.2s;
                            ">
                                Essential Only
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;

        // Add to page
        document.body.appendChild(banner);

        // Add hover effects
        const acceptBtn = document.getElementById('cookie-accept-all');
        const essentialBtn = document.getElementById('cookie-essential-only');

        acceptBtn.addEventListener('mouseenter', () => {
            acceptBtn.style.background = '#2ea043';
        });
        acceptBtn.addEventListener('mouseleave', () => {
            acceptBtn.style.background = '#238636';
        });

        essentialBtn.addEventListener('mouseenter', () => {
            essentialBtn.style.background = '#30363d';
        });
        essentialBtn.addEventListener('mouseleave', () => {
            essentialBtn.style.background = '#21262d';
        });

        // Handle button clicks
        acceptBtn.addEventListener('click', () => {
            saveConsent(true);
            banner.remove();
        });

        essentialBtn.addEventListener('click', () => {
            saveConsent(false);
            banner.remove();
        });
    }

    /**
     * Load Umami analytics. Only ever called once someone has accepted.
     */
    function loadAnalytics() {
        if (document.querySelector('script[data-website-id]')) {
            return;
        }
        const script = document.createElement('script');
        script.defer = true;
        script.src = UMAMI_SRC;
        script.dataset.websiteId = UMAMI_WEBSITE_ID;
        document.head.appendChild(script);
    }

    /**
     * Initialize cookie consent on page load
     */
    function init() {
        if (hasAnalyticsConsent()) {
            loadAnalytics();
        }

        // Show banner if needed
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', showConsentBanner);
        } else {
            showConsentBanner();
        }
    }

    // Start the consent system
    init();

})();

/**
 * ============================================================================
 * END OF COOKIE CONSENT - DO NOT DELETE DURING REDESIGNS
 * ============================================================================
 */
