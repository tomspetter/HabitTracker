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
        banner.setAttribute('role', 'region');
        banner.setAttribute('aria-label', 'Cookie choices');
        banner.innerHTML = `
            <style>
                #cookie-consent-banner { position: fixed; z-index: 999999; left: 16px; right: 16px; bottom: 16px; max-width: 760px; margin: 0 auto; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; gap: 14px 28px; padding: 18px 20px 18px 26px; border-radius: 24px; background: #1d1a4b; color: #fff; font: 430 16px/1.45 Gabarito, system-ui, sans-serif; }
                #cookie-consent-banner p { flex: 1 1 300px; margin: 0; }
                #cookie-consent-banner div { display: flex; flex-wrap: wrap; gap: 10px; }
                #cookie-consent-banner button { padding: 11px 18px; border: 0; border-radius: 14px; background: #fff; color: #1d1a4b; font: inherit; font-weight: 600; cursor: pointer; }
                #cookie-consent-banner button:hover { background: #dcdcff; }
                #cookie-consent-banner button:focus-visible { outline: 3px solid #ff9627; outline-offset: 3px; }
                @media (max-width: 520px) { #cookie-consent-banner { left: 10px; right: 10px; bottom: 10px; padding: 16px 18px; } #cookie-consent-banner div { width: 100%; } #cookie-consent-banner button { flex: 1; } }
            </style>
            <p>One cookie keeps you logged in, and the app needs it. Can we also count visits with Umami, a privacy-focused analytics service?</p>
            <div>
                <button type="button" id="cookie-essential-only">Essential only</button>
                <button type="button" id="cookie-accept-all">Accept all</button>
            </div>
        `;

        // Add to page
        document.body.prepend(banner); // first in the page, so keyboard users reach it first

        const acceptBtn = document.getElementById('cookie-accept-all');
        const essentialBtn = document.getElementById('cookie-essential-only');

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
