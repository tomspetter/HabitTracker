// Local and self-hosted copies: send app links to their own /app/ folder, not the live app.
if (!/(^|\.)chainofdots\.com$/.test(location.hostname)) {
    document.querySelectorAll('a[href^="https://app.chainofdots.com/"]').forEach(link => {
        link.href = link.href.replace('https://app.chainofdots.com/', 'app/');
    });
}
