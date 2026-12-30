/* Browsers that can install the app say so once, early, before the rest of the page is
   ready. Hold on to it so the app can offer its own button. */
window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    window.installPrompt = event;
    window.dispatchEvent(new Event('installchange'));
});
window.addEventListener('appinstalled', function () {
    window.installPrompt = null;
    window.dispatchEvent(new Event('installchange'));
});
