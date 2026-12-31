// The app. After changing this, run: node build.mjs
const { useState, useEffect } = React;

// Where the website is: app.example.com sits beside example.com, and example.com/app/ sits inside it.
const SITE = window.location.host.startsWith('app.')
    ? `${window.location.protocol}//${window.location.host.slice(4)}/`
    : '../';

// ====================================================================
// SHARED PIECES
// ====================================================================
const PAGES = [['tracker', 'Tracker'], ['statistics', 'Statistics'], ['settings', 'Settings']];

const TopBar = ({ page, onNavigate, onLogout }) => (
    <header className="tk-top">
        <img src="images/logo-dark.svg" alt="ChainOfDots" />
        <nav aria-label="Main">
            {PAGES.map(([id, label]) => (
                <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => onNavigate(id)}>{label}</button>
            ))}
        </nav>
        <button type="button" className="tk-btn tk-line tk-small" onClick={onLogout}>Log out</button>
    </header>
);

const Footer = () => (
    <footer className="tk-footer">
        <span>Made by <a href="https://tomspetter.com/" target="_blank" rel="noopener">Tom Spetter</a>. Version 2.10.0</span>
        <span className="tk-links">
            <a href={`${SITE}privacy.html`}>Privacy</a>
            <a href={`${SITE}terms.html`}>Terms</a>
            <a href="https://github.com/tomspetter/HabitTracker" target="_blank" rel="noopener noreferrer">View on GitHub</a>
            <a href="https://buymeacoffee.com/tomspetter" target="_blank" rel="noopener noreferrer">Buy me a coffee</a>
        </span>
    </footer>
);

// Shown in place of someone's habits until they have loaded.
const LoadNote = ({ loadState, onRetryLoad }) => (loadState === 'error' ? (
    <div className="tk-note" role="alert">
        <h2>Your habits didn’t load</h2>
        <p>Nothing has been changed or deleted. Check your connection and try again.</p>
        <button type="button" className="tk-btn" onClick={onRetryLoad}>Try again</button>
    </div>
) : <p className="tk-note" role="status">Loading your habits…</p>);

// Moves keyboard and screen reader users to the page's heading when what's on
// screen changes. Without it they are sent back to the top of the document.
const focusTitle = () => {
    const title = document.querySelector('.tk h1');
    if (title) title.focus({ preventScroll: true });
};

// Opens a <dialog>, and hands focus back to whatever opened it afterwards.
const useDialog = () => {
    const ref = React.useRef(null);
    const [opener] = useState(() => document.activeElement);
    useEffect(() => {
        ref.current.showModal();
        return () => setTimeout(() => {
            if (opener && opener.isConnected && opener !== document.body) opener.focus();
            else if (document.activeElement === document.body) focusTitle();
        }, 0);
    }, []);
    return ref;
};

const Field = ({ id, label, hint, error, ...input }) => (
    <div className="tk-field">
        <label htmlFor={id}>{label}</label>
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined} {...input} />
        {hint && !error && <p id={`${id}-hint`} className="tk-hint">{hint}</p>}
        {error && <p id={`${id}-error`} className="tk-error" role="alert">{error}</p>}
    </div>
);

const KeepLoggedIn = ({ checked, onChange, disabled }) => (
    <div className="tk-check">
        <input id="keep-input" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} disabled={disabled} aria-describedby="keep-hint" />
        <label htmlFor="keep-input">Keep me logged in</label>
        <p id="keep-hint" className="tk-hint">So ticking off a habit takes one tap, not a password every time. Lasts 30 days from your last visit, using a cookie. Untick it on a shared computer.</p>
    </div>
);

const LoginScreen = ({ onLogin, notice }) => {
    const [keep, setKeep] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [verificationCode, setVerificationCode] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState(notice || '');
    // The website's sign-up buttons link here with #signup
    const [isRegistering, setIsRegistering] = useState(window.location.hash === '#signup');
    const [awaitingVerification, setAwaitingVerification] = useState(false);
    const [loading, setLoading] = useState(false);
    const [canResend, setCanResend] = useState(true);
    const [resendCooldown, setResendCooldown] = useState(0);

    // Password reset states
    const [showPasswordReset, setShowPasswordReset] = useState(false);
    const [resetStep, setResetStep] = useState(1); // 1: enter email, 2: enter code, 3: new password
    const [resetToken, setResetToken] = useState('');
    const [newPassword, setNewPassword] = useState('');

    // Cooldown timer for resend button
    React.useEffect(() => {
        if (resendCooldown > 0) {
            const timer = setTimeout(() => {
                setResendCooldown(resendCooldown - 1);
                if (resendCooldown === 1) setCanResend(true);
            }, 1000);
            return () => clearTimeout(timer);
        }
    }, [resendCooldown]);

    const handleResendCode = async () => {
        if (!canResend) return;

        setError('');
        setMessage('');
        setLoading(true);

        try {
            const csrfResponse = await fetch('api/auth.php?action=csrf');
            const csrfData = await csrfResponse.json();

            const response = await fetch('api/auth.php?action=resend', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    csrf_token: csrfData.csrf_token
                })
            });

            const data = await response.json();

            if (data.success) {
                setMessage(data.message);
                setCanResend(false);
                setResendCooldown(60);
            } else {
                setError(data.error);
            }
        } catch (err) {
            setError('The code didn\u2019t send. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    // Password reset handlers
    const handleForgotPassword = async () => {
        setShowPasswordReset(true);
        setResetStep(1);
        setError('');
        setMessage('');
    };

    const handleResetPasswordStep = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');
        setLoading(true);

        try {
            const csrfResponse = await fetch('api/auth.php?action=csrf');
            const csrfData = await csrfResponse.json();

            // Step 1: Request reset code
            if (resetStep === 1) {
                const response = await fetch('api/auth.php?action=forgot-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    setResetStep(2);
                    setCanResend(false);
                    setResendCooldown(60);
                } else {
                    setError(data.error);
                }
            }
            // Step 2: Verify reset code
            else if (resetStep === 2) {
                const response = await fetch('api/auth.php?action=verify-reset-code', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        code: verificationCode,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    setResetToken(data.reset_token);
                    setMessage('');
                    setResetStep(3);
                } else {
                    setError(data.error);
                }
            }
            // Step 3: Set new password
            else if (resetStep === 3) {
                const response = await fetch('api/auth.php?action=reset-password', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        reset_token: resetToken,
                        new_password: newPassword,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    setMessage('Password changed. Log in with your new one.');
                    setShowPasswordReset(false);
                    setResetStep(1);
                    setPassword('');
                    setVerificationCode('');
                    setNewPassword('');
                    setResetToken('');
                } else {
                    setError(data.error);
                }
            }
        } catch (err) {
            setError('We couldn\u2019t reach the server. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleResendResetCode = async () => {
        if (!canResend) return;

        setError('');
        setMessage('');
        setLoading(true);

        try {
            const csrfResponse = await fetch('api/auth.php?action=csrf');
            const csrfData = await csrfResponse.json();

            const response = await fetch('api/auth.php?action=resend-reset-code', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email,
                    csrf_token: csrfData.csrf_token
                })
            });

            const data = await response.json();

            if (data.success) {
                setMessage(data.message);
                setCanResend(false);
                setResendCooldown(60);
            } else {
                setError(data.error);
            }
        } catch (err) {
            setError('The code didn\u2019t send. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setMessage('');
        setLoading(true);

        try {
            // Get CSRF token
            const csrfResponse = await fetch('api/auth.php?action=csrf');
            const csrfData = await csrfResponse.json();

            // Registration - Step 1: Send verification code
            if (isRegistering && !awaitingVerification) {
                const response = await fetch('api/auth.php?action=register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        password,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    setAwaitingVerification(true);
                    setCanResend(false);
                    setResendCooldown(60);
                } else {
                    setError(data.error);
                }
            }
            // Registration - Step 2: Verify code
            else if (isRegistering && awaitingVerification) {
                const response = await fetch('api/auth.php?action=verify', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        code: verificationCode,
                        keep,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    // User is now logged in
                    onLogin(data.user.email, data.csrf_token, keep);
                } else {
                    setError(data.error);
                }
            }
            // Login
            else {
                const response = await fetch('api/auth.php?action=login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email,
                        password,
                        keep,
                        csrf_token: csrfData.csrf_token
                    })
                });

                const data = await response.json();

                if (data.success) {
                    onLogin(data.user.email, data.csrf_token, keep);
                } else {
                    setError(data.error);
                }
            }
        } catch (err) {
            setError('We couldn\u2019t reach the server. Check your connection and try again.');
        } finally {
            setLoading(false);
        }
    };

    // Every screen here is the same form with different fields.
    const view = showPasswordReset ? ['reset-email', 'reset-code', 'reset-password'][resetStep - 1]
        : awaitingVerification ? 'verify' : isRegistering ? 'signup' : 'login';

    const screen = {
        'login': { title: 'Welcome back', intro: 'Log in to keep your chain going.', action: 'Log in', busy: 'Logging in…' },
        'signup': { title: 'Start your first chain', intro: 'Free, open source, and no ads.', action: 'Send my code', busy: 'Sending…', step: 1, of: 2 },
        'verify': { title: 'Check your email', intro: <React.Fragment>We sent an email to <strong>{email}</strong>. Enter the 6-digit code from it.</React.Fragment>, action: 'Create my account', busy: 'Checking…', step: 2, of: 2 },
        'reset-email': { title: 'Reset your password', intro: 'We’ll email you a code to confirm it’s you.', action: 'Send my code', busy: 'Sending…', step: 1, of: 3 },
        'reset-code': { title: 'Check your email', intro: <React.Fragment>If there’s an account for <strong>{email}</strong>, a 6-digit code is on its way.</React.Fragment>, action: 'Check code', busy: 'Checking…', step: 2, of: 3 },
        'reset-password': { title: 'Choose a new password', intro: 'Your code worked.', action: 'Save new password', busy: 'Saving…', step: 3, of: 3 },
    }[view];

    const codeView = view === 'verify' || view === 'reset-code';
    const notReady = (codeView && verificationCode.length !== 6) || (view === 'reset-password' && newPassword.length < 8);

    const clearNotes = () => { setError(''); setMessage(''); };
    const backToLogin = () => {
        setShowPasswordReset(false);
        setResetStep(1);
        setVerificationCode('');
        setNewPassword('');
        setIsRegistering(false);
        clearNotes();
    };

    return (
        <div className="tk">
            <header className="tk-top"><a href={SITE}><img src="images/logo-dark.svg" alt="ChainOfDots home" /></a></header>
            <main className="tk-glow">
                <div className="tk-head tk-head-small">
                    <h1 tabIndex={-1}>{screen.title}</h1>
                    <p>{screen.intro}</p>
                </div>
                <div className="tk-panel tk-door">
                    {screen.of && (
                        <div className="tk-steps" role="img" aria-label={`Step ${screen.step} of ${screen.of}`}>
                            {Array.from({ length: screen.of }, (_, i) => <i key={i} className={i < screen.step ? 'tk-on' : ''} />)}
                        </div>
                    )}
                    <form key={view} onSubmit={showPasswordReset ? handleResetPasswordStep : handleSubmit}>
                        {(view === 'login' || view === 'signup' || view === 'reset-email') && (
                            <Field id="email-input" label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={loading} autoFocus />
                        )}
                        {(view === 'login' || view === 'signup') && (
                            <Field id="password-input" label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={loading}
                                {...(view === 'signup' ? { autoComplete: 'new-password', minLength: 8, hint: 'At least 8 characters.' } : { autoComplete: 'current-password' })} />
                        )}
                        {codeView && (
                            <Field id="code-input" label="6-digit code" hint="The code works for 15 minutes." type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6" pattern="[0-9]{6}" className="tk-code" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))} required disabled={loading} autoFocus />
                        )}
                        {view === 'reset-password' && (
                            <Field id="new-password-input" label="New password" hint="At least 8 characters." type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required disabled={loading} autoFocus />
                        )}
                        {(view === 'login' || view === 'signup') && <KeepLoggedIn checked={keep} onChange={setKeep} disabled={loading} />}
                        {message && <p className="tk-good" role="status">{message}</p>}
                        {error && <p className="tk-error" role="alert">{error}</p>}
                        <button type="submit" className="tk-btn tk-wide" disabled={loading || notReady}>{loading ? screen.busy : screen.action}</button>
                    </form>
                    <div className="tk-also">
                        {view === 'login' && <button type="button" disabled={loading} onClick={handleForgotPassword}>Forgot your password?</button>}
                        {view === 'login' && <p>New here? <button type="button" disabled={loading} onClick={() => { setIsRegistering(true); clearNotes(); }}>Sign up free</button></p>}
                        {view === 'signup' && <p>Already have an account? <button type="button" disabled={loading} onClick={backToLogin}>Log in</button></p>}
                        {codeView && (
                            <button type="button" disabled={!canResend || loading} onClick={view === 'verify' ? handleResendCode : handleResendResetCode}>
                                {canResend ? 'Send a new code' : `Send a new code in ${resendCooldown}s`}
                            </button>
                        )}
                        {view === 'verify' && <button type="button" disabled={loading} onClick={() => { setAwaitingVerification(false); setVerificationCode(''); clearNotes(); }}>Use a different email</button>}
                        {showPasswordReset && <button type="button" disabled={loading} onClick={backToLogin}>Back to log in</button>}
                    </div>
                </div>
            </main>
            <Footer />
        </div>
    );
};

// ====================================================================
// DATES, STREAKS AND COLOURS
// Days are 'YYYY-MM-DD' strings, the same keys the API uses.
// ====================================================================
const localDayKey = (date = new Date()) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

const addDays = (key, n) => {
    const d = new Date(`${key}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

const formatDay = (key, options) =>
    new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...options });

// Names the year too, unless it's this one
const longDay = (key) => formatDay(key, { weekday: 'long', month: 'long', day: 'numeric', ...(key.slice(0, 4) !== localDayKey().slice(0, 4) && { year: 'numeric' }) });

// Earlier years can't be changed. The last week always can, so December 31 can still
// be ticked in the first days of January.
const isLocked = (key, todayKey) => key.slice(0, 4) < todayKey.slice(0, 4) && key < addDays(todayKey, -7);

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Which days of the week a habit is for, like "1111100", Monday first. Its schedule is
// a list of [from, days], oldest first, so new days never alter the past. The first
// "from" is empty: since forever. No schedule means every day. A paused habit is one
// with no days from some date on. security.php has the same rules.
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const EVERY_DAY = '1111111';
const PAUSED = '0000000';

const daysOn = (schedule, key) => (schedule || []).reduce((found, [from, days]) => (from <= key ? days : found), EVERY_DAY);

const isDue = (habit, key) => !habit.schedule || daysOn(habit.schedule, key)[(new Date(`${key}T00:00:00Z`).getUTCDay() + 6) % 7] === '1';

const isPaused = (habit) => !!habit.schedule && habit.schedule[habit.schedule.length - 1][1] === PAUSED;

// The days a habit is for now, or was for before it was paused
const chosenDays = (habit) => (habit.schedule || []).reduce((found, [, days]) => (days === PAUSED ? found : days), EVERY_DAY);

const withDays = (schedule, from, days) => {
    const kept = (schedule || [['', EVERY_DAY]]).filter(([start]) => start < from);
    if (kept.length && kept[kept.length - 1][1] === days) return kept;
    return [...kept, [kept.length ? from : '', days]];
};

// Habits that aren't paused are due at least once a week
const nextDueDay = (habits, todayKey) => {
    const week = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i + 1));
    return week.find(key => habits.some(h => isDue(h, key))) || week[0];
};

// "tomorrow", or the name of the day
const whenIs = (key, todayKey) => (key === addDays(todayKey, 1) ? 'tomorrow' : `on ${formatDay(key, { weekday: 'long' })}`);

// A chain carries on over days off and pauses, and a tick on one counts as a bonus. An unticked
// today doesn't break it until the day is over.
const currentStreakOf = (habit, days = {}, todayKey) => {
    const first = Object.keys(days).filter(key => days[key]).sort()[0];
    let key = days[todayKey] ? todayKey : addDays(todayKey, -1);
    let streak = 0;
    while (key >= first && (days[key] || !isDue(habit, key))) {
        if (days[key]) streak++;
        key = addDays(key, -1);
    }
    return streak;
};

// Whether nothing was missed between two ticked days
const joins = (habit, from, to) => {
    let key = addDays(from, 1);
    while (key < to && !isDue(habit, key)) key = addDays(key, 1);
    return key === to;
};

// Every day in a chain: ticked, or off or paused between two ticked days
const chainDaysOf = (habit, days = {}) => {
    const ticked = Object.keys(days).filter(key => days[key]).sort();
    const found = new Set(ticked);
    ticked.slice(1).forEach((key, i) => {
        if (!joins(habit, ticked[i], key)) return;
        for (let between = addDays(ticked[i], 1); between < key; between = addDays(between, 1)) found.add(between);
    });
    return found;
};

const longestStreakOf = (habit, days = {}, todayKey) => {
    let longest = 0;
    let run = 0;
    let previous = null;
    Object.keys(days).filter(key => days[key] && key <= todayKey).sort().forEach(key => {
        run = previous && joins(habit, previous, key) ? run + 1 : 1;
        longest = Math.max(longest, run);
        previous = key;
    });
    return longest;
};

// Chains worth celebrating, longest first. Confetti comes out for that many seconds, and
// more power throws it higher and wider. A year's worth fills the whole screen.
const MILESTONES = [
    { length: 365, pieces: 320, seconds: 4.5, power: 2, fillScreen: true, note: 'A whole year of dots, all linked. What an incredible thing to have done.' },
    { length: 100, pieces: 260, seconds: 3, power: 1.7, note: 'One hundred dots, all linked. That’s something to be proud of.' },
    { length: 30, pieces: 80, seconds: 1.4, power: 1, note: 'That takes some doing. Look how far you’ve come in your year below.' },
    { length: 7, pieces: 50, seconds: 1.4, power: 1, note: 'You’re off to a great start.' }
];
const milestoneAt = (n) => MILESTONES.find(m => m.length === n);

const listNames = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

const MAX_HABITS = 6; // at a time
const MAX_KEPT = 30; // with paused ones, the same as on the server
const HABIT_COLORS = [
    { name: 'Red', value: '#ff5146' },
    { name: 'Orange', value: '#ff9627' },
    { name: 'Yellow', value: '#ffd12e' },
    { name: 'Green', value: '#25c274' },
    { name: 'Blue', value: '#3a86ff' },
    { name: 'Purple', value: '#9457ff' },
];

// Habits saved before colours could be chosen all carry the placeholder 'blue'.
// Give those the colour of their position, without doubling up on a chosen one.
// Paused habits keep theirs, even if another habit uses it now.
const withColors = (all) => {
    const active = colorActive(all.filter(h => !isPaused(h)));
    const palette = HABIT_COLORS.map(c => c.value);
    return all.map((h, i) => (!isPaused(h) ? active.shift() : palette.includes(h.color) ? h : { ...h, color: palette[i % palette.length] }));
};

const colorActive = (habits) => {
    const palette = HABIT_COLORS.map(c => c.value);
    const used = new Set();
    const kept = habits.map(h => {
        if (!palette.includes(h.color) || used.has(h.color)) return null;
        used.add(h.color);
        return h.color;
    });
    return habits.map((h, i) => {
        let color = kept[i];
        if (!color) {
            const own = palette[i % palette.length];
            color = used.has(own) ? palette.find(c => !used.has(c)) || own : own;
            used.add(color);
        }
        return { ...h, color };
    });
};

// ====================================================================
// CHANGES
// Everything someone does becomes a small change, such as "tick this habit on
// this day". Only changes are sent to the server, never the whole copy, so a
// tab that is behind can't undo what another device did.
// ====================================================================
const applyChanges = (start, changes) => changes.reduce(({ habits, habitData }, c) => {
    if (c.type === 'add') return { habits: [...habits, { id: c.habit, name: c.name, color: c.color, schedule: c.days && withDays(null, '', c.days) }], habitData };
    if (c.type === 'order') {
        const place = (h) => (c.habits.includes(h.id) ? c.habits.indexOf(h.id) : c.habits.length);
        return { habits: [...habits].sort((a, b) => place(a) - place(b)), habitData };
    }
    if (!habits.some(h => h.id === c.habit)) return { habits, habitData }; // deleted elsewhere
    if (c.type === 'edit') {
        const { type, habit, days, from, ...values } = c;
        return { habits: habits.map(h => (h.id === habit ? { ...h, ...values, ...(days && { schedule: withDays(h.schedule, from, days) }) } : h)), habitData };
    }
    if (c.type === 'delete') {
        const { [c.habit]: gone, ...rest } = habitData;
        return { habits: habits.filter(h => h.id !== c.habit), habitData: rest };
    }
    return { habits, habitData: { ...habitData, [c.habit]: { ...habitData[c.habit], [c.date]: c.done } } }; // tick
}, start);

// ====================================================================
// DAYS OF THE WEEK
// One dot per day, like a week of the year view. Days next to each other link up.
// ====================================================================
const DayPicker = ({ days, label, onChange }) => {
    const [stuck, setStuck] = useState(false); // tried to turn off the only day
    const toggle = (i) => {
        const next = days.slice(0, i) + (days[i] === '1' ? '0' : '1') + days.slice(i + 1);
        setStuck(!next.includes('1'));
        if (next.includes('1')) onChange(next);
    };
    return (
        <div className="tk-week">
            <div role="group" aria-label={label}>
                {WEEKDAYS.map((name, i) => (
                    <button key={name} type="button" className={days[i] === '1' && days[i + 1] === '1' ? 'tk-week-next' : undefined} aria-label={name} aria-pressed={days[i] === '1'} onClick={() => toggle(i)}><span aria-hidden="true">{name[0]}</span><i /></button>
                ))}
            </div>
            <p className="tk-hint" role="status">{stuck && 'A habit needs at least one day.'}</p>
        </div>
    );
};

// ====================================================================
// ADD / EDIT HABITS
// Works on a draft: nothing changes until the person saves.
// ====================================================================
const HabitDialog = ({ mode, habits, habitData, todayKey, onSave, onClose }) => {
    const dialogRef = useDialog();
    const adding = mode === 'add';
    const before = React.useRef(habits).current; // the list may refresh while this is open
    const [draft, setDraft] = useState(() => {
        if (!adding) return habits.map(h => ({ ...h, days: chosenDays(h), paused: isPaused(h) }));
        // A colour no habit has, or else one that only a paused habit has
        const free = HABIT_COLORS.find(c => !habits.some(h => h.color === c.value)) || HABIT_COLORS.find(c => !habits.some(h => h.color === c.value && !isPaused(h))) || HABIT_COLORS[0];
        return [{ id: newHabitId(), name: '', color: free.value, days: EVERY_DAY }];
    });
    const [paletteFor, setPaletteFor] = useState(adding ? draft[0].id : null);
    const [showErrors, setShowErrors] = useState(false);

    // Moving or deleting a row replaces its buttons, so put focus back afterwards.
    const [said, setSaid] = useState('');
    const focusAfter = React.useRef([]);
    useEffect(() => {
        const target = focusAfter.current.map(id => document.getElementById(id)).find(el => el && !el.disabled);
        focusAfter.current = [];
        if (target) target.focus();
    }, [draft]);

    const kept = draft.filter(h => !h.removed);
    const removed = draft.filter(h => h.removed);
    const active = draft.filter(h => !h.paused);
    const paused = draft.filter(h => h.paused);
    const full = active.filter(h => !h.removed).length >= MAX_HABITS;
    const missingName = kept.some(h => !h.name.trim());

    const update = (id, changes) => setDraft(draft.map(h => (h.id === id ? { ...h, ...changes } : h)));

    // Two habits never share a colour: picking a used one swaps them.
    const pickColor = (id, color) => {
        const old = draft.find(h => h.id === id).color;
        setDraft(draft.map(h => (h.id === id ? { ...h, color } : h.color === color && !h.paused ? { ...h, color: old } : h)));
    };

    const pause = (h, label) => {
        focusAfter.current = [`tk-resume-${h.id}`, `tk-paused-title`];
        setPaletteFor(null);
        setSaid(`${label} will be paused when you save`);
        update(h.id, { paused: true, name: h.name.trim() || before.find(b => b.id === h.id).name });
    };

    const resume = (h) => {
        const taken = (color) => active.some(a => a.color === color);
        const color = taken(h.color) ? HABIT_COLORS.map(c => c.value).find(c => !taken(c)) || h.color : h.color;
        focusAfter.current = [`tk-pause-${h.id}`];
        setSaid(`${h.name} will carry on when you save`);
        update(h.id, { paused: false, color });
    };

    const move = (index, by) => {
        const item = active[index];
        const next = draft.filter(h => h !== item);
        next.splice(next.indexOf(active[index + by]) + (by > 0 ? 1 : 0), 0, item);
        focusAfter.current = by < 0 ? [`tk-up-${item.id}`, `tk-down-${item.id}`] : [`tk-down-${item.id}`, `tk-up-${item.id}`];
        setSaid(`${item.name.trim() || 'This habit'} is now ${index + by + 1} of ${active.length}`);
        setDraft(next);
    };

    const submit = (e) => {
        e.preventDefault();
        if (missingName) {
            setShowErrors(true);
            const first = kept.find(h => !h.name.trim());
            document.getElementById(`tk-name-${first.id}`).focus();
            return;
        }
        if (adding) {
            onSave(kept.map(h => ({ type: 'add', habit: h.id, name: h.name.trim(), color: h.color, days: h.days })));
            return;
        }
        // Only what was changed here, so edits from another device are left alone
        const changes = removed.map(h => ({ type: 'delete', habit: h.id }));
        kept.forEach(h => {
            const old = before.find(b => b.id === h.id);
            const values = {};
            if (h.name.trim() !== old.name) values.name = h.name.trim();
            if (h.color !== old.color) values.color = h.color;
            if (h.paused !== isPaused(old)) {
                values.days = h.paused ? PAUSED : h.days;
                values.from = todayKey;
            } else if (!h.paused && h.days !== chosenDays(old)) {
                values.days = h.days;
                // From today on, or from the start if there is no past to protect
                const ticks = habitData[h.id] || {};
                values.from = Object.keys(ticks).some(key => ticks[key] && key < todayKey) ? todayKey : '';
            }
            if (Object.keys(values).length > 0) changes.push({ type: 'edit', habit: h.id, ...values });
        });
        const order = kept.map(h => h.id);
        const oldOrder = before.map(h => h.id).filter(id => order.includes(id));
        if (order.join() !== oldOrder.join()) changes.push({ type: 'order', habits: order });
        onSave(changes);
    };

    const tickedDays = (id) => Object.values(habitData[id] || {}).filter(Boolean).length;
    const colors = adding
        ? HABIT_COLORS.filter(c => !habits.some(h => h.color === c.value && !isPaused(h)))
        : HABIT_COLORS;

    const removedRow = (h) => (
        <li key={h.id} className="tk-row tk-removed">
            <p><strong>{h.name.trim() || 'this habit'}</strong> and its {plural(tickedDays(h.id), 'ticked day')} will be deleted for good when you save.</p>
            <button type="button" id={`tk-keep-${h.id}`} className="tk-btn tk-line tk-small" onClick={() => { focusAfter.current = [`tk-delete-${h.id}`]; update(h.id, { removed: false }); }}>Keep it</button>
        </li>
    );

    const deleteButton = (h, label) => (
        <button type="button" id={`tk-delete-${h.id}`} aria-label={`Delete ${label}`} disabled={kept.length === 1} title={kept.length === 1 ? 'You need at least one habit' : 'Delete'} onClick={() => { focusAfter.current = [`tk-keep-${h.id}`]; setSaid(`${label} will be deleted when you save`); update(h.id, { removed: true }); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg></button>
    );

    return (
        <dialog ref={dialogRef} className="tk-dialog" aria-labelledby="tk-dialog-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
            <form onSubmit={submit} noValidate>
                <h2 id="tk-dialog-title">{adding ? 'Add a habit' : 'Edit habits'}</h2>
                <ul className="tk-rows">
                    {active.map((h, index) => {
                        const colorName = (HABIT_COLORS.find(c => c.value === h.color) || {}).name;
                        const label = h.name.trim() || 'this habit';
                        const invalid = showErrors && !h.removed && !h.name.trim();
                        if (h.removed) return removedRow(h);
                        return (
                            <li key={h.id} className="tk-row" style={{ '--c': h.color }}>
                                {!adding && (
                                    <button type="button" className="tk-swatch" aria-expanded={paletteFor === h.id} aria-label={`Change color of ${label}, now ${colorName}`} onClick={() => setPaletteFor(paletteFor === h.id ? null : h.id)} />
                                )}
                                <div className="tk-field">
                                    <label htmlFor={`tk-name-${h.id}`} className={adding ? '' : 'tk-hidden'}>{adding ? 'What do you want to do?' : `Name of habit ${index + 1}`}</label>
                                    <input id={`tk-name-${h.id}`} type="text" value={h.name} maxLength={60} autoFocus={adding} autoComplete="off" aria-invalid={invalid} aria-describedby={invalid ? `tk-error-${h.id}` : undefined} onChange={(e) => update(h.id, { name: e.target.value })} />
                                    {invalid && <p id={`tk-error-${h.id}`} className="tk-error">Give this habit a name.</p>}
                                </div>
                                {!adding && (
                                    <div className="tk-tools">
                                        <button type="button" id={`tk-up-${h.id}`} aria-label={`Move ${label} up`} disabled={index === 0} onClick={() => move(index, -1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg></button>
                                        <button type="button" id={`tk-down-${h.id}`} aria-label={`Move ${label} down`} disabled={index === active.length - 1} onClick={() => move(index, 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></button>
                                        <button type="button" id={`tk-pause-${h.id}`} aria-label={`Pause ${label}`} title="Pause" onClick={() => pause(h, label)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12" /></svg></button>
                                        {deleteButton(h, label)}
                                    </div>
                                )}
                                {paletteFor === h.id && (
                                    <div className="tk-palette" role="group" aria-label={`Color for ${label}`}>
                                        {colors.map(c => (
                                            <button key={c.value} type="button" style={{ '--c': c.value }} aria-label={c.name} aria-pressed={h.color === c.value} onClick={() => pickColor(h.id, c.value)} />
                                        ))}
                                    </div>
                                )}
                                {adding && <p className="tk-week-title">Which days?</p>}
                                <DayPicker days={h.days} label={`Days for ${label}`} onChange={(days) => update(h.id, { days })} />
                            </li>
                        );
                    })}
                </ul>
                {!adding && active.length > 0 && <p className="tk-hint">Days off don’t break a chain. Changing the days doesn’t alter the days before today.</p>}
                {!adding && paused.length > 0 && (
                    <section className="tk-paused" aria-labelledby="tk-paused-title">
                        <h3 id="tk-paused-title" tabIndex={-1}>Paused</h3>
                        <p>Their dots and chains are kept, and carry on when you resume.{full && ` You can have ${MAX_HABITS} habits at a time, so pause or delete one to bring another back.`}</p>
                        <ul className="tk-rows">
                            {paused.map(h => (h.removed ? removedRow(h) : (
                                <li key={h.id} className="tk-row" style={{ '--c': h.color }}>
                                    <strong>{h.name}</strong>
                                    <button type="button" id={`tk-resume-${h.id}`} className="tk-btn tk-line tk-small" aria-label={`Resume ${h.name}`} disabled={full} onClick={() => resume(h)}>Resume</button>
                                    <div className="tk-tools">{deleteButton(h, h.name)}</div>
                                </li>
                            )))}
                        </ul>
                    </section>
                )}
                <p className="tk-hidden" role="status">{said}</p>
                <div className="tk-dialog-actions">
                    <button type="button" className="tk-btn tk-line" onClick={onClose}>Cancel</button>
                    <button type="submit" className="tk-btn">
                        {adding ? 'Add habit' : removed.length ? `Save and delete ${plural(removed.length, 'habit')}` : 'Save changes'}
                    </button>
                </div>
            </form>
        </dialog>
    );
};

const newHabitId = () => `new-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`; // until the server gives it one

// The very first habit, added right on the page instead of in a dialog.
const FirstHabit = ({ onSave }) => {
    const [name, setName] = useState('');
    const [error, setError] = useState('');
    const add = (habitName) => onSave([{ type: 'add', habit: newHabitId(), name: habitName, color: HABIT_COLORS[0].value }]);
    const submit = (e) => {
        e.preventDefault();
        if (name.trim()) return add(name.trim());
        setError('Type a habit, or pick one below.');
        document.getElementById('first-habit').focus();
    };
    return (
        <div className="tk-note tk-first">
            <h2>Pick your first habit</h2>
            <p>Choose something small you want to do every day. You can add more later.</p>
            <form onSubmit={submit} noValidate>
                <Field id="first-habit" label="What do you want to do every day?" type="text" maxLength={60} autoComplete="off" value={name} error={error} onChange={(e) => { setName(e.target.value); setError(''); }} />
                <button type="submit" className="tk-btn">Start this habit</button>
            </form>
            <p id="first-ideas">Or pick one:</p>
            <div className="tk-ideas" role="group" aria-labelledby="first-ideas">
                {['Read', 'Walk', 'Stretch', 'Drink water', 'Meditate'].map(idea => <button key={idea} type="button" onClick={() => add(idea)}>{idea}</button>)}
            </div>
        </div>
    );
};

// ====================================================================
// ADD TO HOME SCREEN
// ====================================================================
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

const InstallHelp = () => {
    const [ready, setReady] = useState(!!window.installPrompt);
    useEffect(() => {
        const check = () => setReady(!!window.installPrompt);
        window.addEventListener('installchange', check);
        return () => window.removeEventListener('installchange', check);
    }, []);
    const install = () => {
        window.installPrompt.prompt();
        window.installPrompt = null; // each one works once
        setReady(false);
    };
    // iPads call themselves Macs, but only they have a touch screen
    const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (ready) return <button type="button" className="tk-btn tk-line tk-small" onClick={install}>Add to home screen</button>;
    return <p>{isApple
        ? 'Tap your browser’s Share button, then “Add to Home Screen”. You’ll need to log in once more when you first open it from there.'
        : 'Open your browser’s menu and choose “Install” or “Add to home screen”.'}</p>;
};

// ====================================================================
// EMAIL REMINDERS
// Off until someone ticks the box. Changes are saved right away.
// ====================================================================
const hourName = (hour) => new Date(2026, 0, 1, hour).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

const Reminders = ({ title, csrfToken }) => {
    const [saved, setSaved] = useState(null); // what the server has, once we know
    const [hour, setHour] = useState(19);
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState({});

    useEffect(() => {
        fetch('api/account.php?action=reminder').then(r => r.json()).then(result => {
            if (!result.success || !result.available) return;
            setSaved(result);
            if (result.hour !== null) setHour(result.hour);
        }).catch(err => console.error('Failed to load reminders:', err));
    }, []);

    const save = async (newHour) => {
        setNote({});
        setBusy(true);
        try {
            const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            setSaved(await postJSON('api/account.php?action=reminder', { hour: newHour, timezone, csrf_token: csrfToken }));
            if (newHour !== null) setHour(newHour);
            setNote({ good: newHour === null ? 'Reminders are off.' : `Saved. We’ll email you around ${hourName(newHour)}.` });
        } catch (err) {
            setNote({ bad: problemText(err) });
        } finally {
            setBusy(false);
        }
    };

    if (!saved) return null; // email is off on this server, or it can't be reached
    const on = saved.hour !== null;
    return (
        <div className="tk-remind">
            <h3>{title}</h3>
            <div className="tk-check">
                <input id="remind-input" type="checkbox" checked={on} disabled={busy} onChange={(e) => save(e.target.checked ? hour : null)} aria-describedby="remind-hint" />
                <label htmlFor="remind-input">Email me a reminder</label>
                <p id="remind-hint" className="tk-hint">Only on days with something left to tick. It never names your habits, and it pauses if you’re away for two weeks.</p>
            </div>
            <div className="tk-remind-time">
                <label htmlFor="remind-hour">Around</label>
                <select id="remind-hour" value={hour} disabled={busy} onChange={(e) => (on ? save(Number(e.target.value)) : setHour(Number(e.target.value)))}>
                    {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourName(h)}</option>)}
                </select>
                {on && <span>{saved.timezone.replace(/_/g, ' ')} time</span>}
            </div>
            <p className={note.bad ? 'tk-error' : 'tk-good'} role="status">{note.bad || note.good}</p>
        </div>
    );
};

// ====================================================================
// TRACKER SCREEN
// ====================================================================

// Twelve calendar months, newest first, ending with the month this day is in.
const buildMonths = (lastKey) => {
    const [year, month] = lastKey.split('-').map(Number);
    return Array.from({ length: 12 }, (_, m) => {
        const first = new Date(Date.UTC(year, month - 1 - m, 1));
        const start = first.toISOString().slice(0, 10);
        const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
        const lead = (first.getUTCDay() + 6) % 7; // weeks start on Monday
        const days = Array.from({ length }, (_, d) => ({
            key: addDays(start, d),
            left: d === 0 || (lead + d) % 7 === 0,
            right: d === length - 1 || (lead + d) % 7 === 6,
        }));
        return { start, lead, days };
    });
};

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Confetti, drawn on one canvas over the page so that hundreds of pieces stay smooth.
const confetti = { pieces: [], canvas: null, last: 0, scroll: 0 };

const stopConfetti = (habitId) => {
    confetti.pieces = habitId === undefined ? [] : confetti.pieces.filter(p => p.habitId !== habitId);
};

const between = (low, high) => low + Math.random() * (high - low);

const drawConfetti = (now) => {
    const { canvas } = confetti;
    if (!confetti.pieces.length) {
        canvas.remove();
        confetti.canvas = null;
        return;
    }
    const wide = document.documentElement.clientWidth;
    const high = window.innerHeight;
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(wide * sharp) || canvas.height !== Math.round(high * sharp)) {
        canvas.width = Math.round(wide * sharp);
        canvas.height = Math.round(high * sharp);
    }
    const passed = Math.min((now - confetti.last) / 1000, 0.05); // no leaps after a pause
    const scrolled = window.scrollY - confetti.scroll;
    confetti.last = now;
    confetti.scroll = window.scrollY;

    const draw = canvas.getContext('2d');
    draw.setTransform(sharp, 0, 0, sharp, 0, 0);
    draw.clearRect(0, 0, wide, high);
    confetti.pieces = confetti.pieces.filter(p => {
        p.wait -= passed;
        if (p.wait > 0) return true;
        if (p.x === undefined) Object.assign(p, p.from(wide, high));
        else p.y -= scrolled;
        p.age += passed;
        p.speedY = Math.min(p.speedY + p.gravity * passed, p.gravity * 0.9); // thrown up, then falls, but not ever faster
        p.x += (p.speedX + Math.sin(p.age * 4 + p.turn) * 18) * passed;
        p.y += p.speedY * passed;
        const fade = Math.min(1, (p.life - p.age) * 3);
        if (fade <= 0 || p.y > high + 30) return false;

        draw.save();
        draw.globalAlpha = fade;
        draw.fillStyle = p.color;
        draw.translate(p.x, p.y);
        if (p.strip) {
            draw.rotate(p.turn + p.age * p.spin);
            draw.scale(1, 0.35 + 0.65 * Math.abs(Math.cos(p.age * 5 + p.turn))); // flutters
            draw.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        } else {
            draw.beginPath();
            draw.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            draw.fill();
        }
        draw.restore();
        return true;
    });
    requestAnimationFrame(drawConfetti);
};

const throwConfetti = (circle, habitId, { pieces, seconds, power, fillScreen }) => {
    if (isCalm()) return;
    const unit = circle.offsetWidth; // everything is thrown in proportion to the circle
    const gravity = unit * 2.4;
    const add = (count, wait, over, life, from) => {
        for (let i = 0; i < count; i++) {
            confetti.pieces.push({
                habitId, gravity, from, age: 0,
                wait: wait + (i / count) * over,
                life: between(life, life + 0.8),
                color: HABIT_COLORS[Math.floor(Math.random() * HABIT_COLORS.length)].value,
                size: between(9, 17) * (power > 1 ? 1.2 : 1),
                strip: i % 3 === 0,
                turn: between(0, 6.3),
                spin: between(-6, 6)
            });
        }
    };
    const thrown = (height) => -Math.sqrt(2 * gravity * height); // the speed that reaches this high

    // A fountain out of the middle of the circle
    add(pieces, 0, seconds, power > 1 ? 4.5 : 2.2, () => {
        const box = circle.getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2, speedX: between(-0.6, 0.6) * unit * power, speedY: thrown(between(0.9, 1.7) * unit * power) };
    });
    if (fillScreen) {
        // One from each bottom corner, then a shower from the top
        [0, 1].forEach(side => add(110, 0.6, 3, 6, (wide, high) => (
            { x: side * wide, y: high, speedX: (side ? -1 : 1) * between(0.05, 0.3) * wide, speedY: thrown(between(0.5, 1) * high) }
        )));
        add(Math.min(Math.max(Math.round(window.innerWidth / 3), 160), 500), 2, 5, 9, (wide) => ({ x: between(0, wide), y: -20, speedX: between(-20, 20), speedY: gravity * 0.3 }));
    }

    if (!confetti.canvas) {
        confetti.canvas = document.createElement('canvas');
        confetti.canvas.className = 'tk-confetti';
        confetti.canvas.setAttribute('aria-hidden', 'true');
        document.body.append(confetti.canvas);
        confetti.last = performance.now();
        confetti.scroll = window.scrollY;
        requestAnimationFrame(drawConfetti);
    }
};

const Tracker = ({ csrfToken, habits, habitData, loadState, saveProblem, onToggle, onSaveHabits, onRetryLoad, onRetrySave, onNavigate, onLogout }) => {
    const [todayKey, setTodayKey] = useState(localDayKey());
    const [openDay, setOpenDay] = useState(null); // null means today
    const [pickedId, setPickedId] = useState(null); // null means all habits
    const [focusKey, setFocusKey] = useState(null);
    const [year, setYear] = useState(null); // null means the last 12 months
    const [dialog, setDialog] = useState(null);
    const monthsRef = React.useRef(null);

    // Roll over to the new day if the page is left open past midnight.
    useEffect(() => {
        const check = () => setTodayKey(localDayKey());
        const timer = setInterval(check, 30000);
        document.addEventListener('visibilitychange', check);
        return () => {
            clearInterval(timer);
            document.removeEventListener('visibilitychange', check);
        };
    }, []);

    const day = openDay || todayKey;
    const isToday = day === todayKey;
    const locked = isLocked(day, todayKey);
    const active = habits.filter(h => !isPaused(h));
    const paused = habits.filter(isPaused);
    const picked = habits.find(h => h.id === pickedId) || (habits.length === 1 ? habits[0] : null);
    const months = React.useMemo(() => buildMonths(year ? `${year}-12-31` : todayKey), [todayKey, year]);

    // Earlier years with a tick in them. This year is always within the last 12 months.
    const years = React.useMemo(() => {
        const start = buildMonths(todayKey)[11].start;
        const found = new Set(year ? [year] : []); // the one on screen stays, even if its last tick is removed
        const old = habits.flatMap(h => Object.entries(habitData[h.id] || {}).filter(([key, on]) => on && key < start).map(([key]) => key.slice(0, 4)));
        old.forEach(y => { if (y < todayKey.slice(0, 4)) found.add(y); });
        return [...found].sort().reverse();
    }, [habits, habitData, todayKey, year]);

    // Tab goes to the open day, or to the newest one if that isn't on screen
    const onScreen = (key) => months.some(m => m.start.slice(0, 7) === key.slice(0, 7));
    const tabKey = [focusKey, day].find(key => key && onScreen(key)) || months[0].days[months[0].days.length - 1].key;
    const done = (habit, key) => !!(habitData[habit.id] || {})[key];

    // Each day shows the habits that weren't paused on it, so pausing one never
    // changes how earlier days look.
    const habitsOn = (key) => (key === todayKey ? active : habits.filter(h => daysOn(h.schedule, key) !== PAUSED || done(h, key)));
    const shown = habitsOn(day);
    const chainDays = React.useMemo(() => (picked ? chainDaysOf(picked, habitData[picked.id]) : null), [picked, habitData]);

    // Until the first tick, say how it works. After it, say what comes next.
    const ticks = countDays(habitData);
    const firstTickToday = ticks === 1 && habits.some(h => done(h, todayKey));

    // Chains that today's tick brought to a milestone. The words stay until tomorrow.
    const reached = (habit) => done(habit, todayKey) && !!milestoneAt(currentStreakOf(habit, habitData[habit.id], todayKey));
    const cheers = !isToday ? [] : MILESTONES
        .map(m => ({ ...m, names: active.filter(h => reached(h) && currentStreakOf(h, habitData[h.id], todayKey) === m.length).map(h => h.name) }))
        .filter(m => m.names.length > 0);

    useEffect(() => () => stopConfetti(), []); // when leaving the tracker

    const tick = (habit, circle) => {
        const days = { ...habitData[habit.id], [day]: !done(habit, day) };
        const milestone = isToday && days[day] && milestoneAt(currentStreakOf(habit, days, todayKey));
        stopConfetti(habit.id);
        if (milestone) throwConfetti(circle, habit.id, milestone);
        onToggle(habit.id, day);
    };

    // The first habit replaces its form, so move on to its circle.
    const hadHabits = React.useRef(habits.length > 0 || loadState !== 'ready');
    useEffect(() => {
        if (loadState !== 'ready') return;
        if (!hadHabits.current && active.length > 0) document.querySelector('.tk-dab').focus({ preventScroll: true });
        hadHabits.current = habits.length > 0;
    }, [habits.length > 0, loadState]);

    // A day off only counts if it was ticked anyway
    const counted = (key) => habitsOn(key).filter(h => isDue(h, key) || done(h, key));
    const total = counted(day).length;
    const doneCount = shown.filter(h => done(h, day)).length;
    const left = total - doneCount;
    const next = whenIs(nextDueDay(active, todayKey), todayKey);
    const status = isToday && !active.length ? 'Everything is paused. Come back when you’re ready.'
        : !total ? (isToday ? `A day off. See you ${next}!` : 'A day off.')
        : !isToday ? `${doneCount} of ${plural(total, 'habit')} done.`
        : !left ? `All linked up. See you ${next}!`
        : total === 1 ? '1 habit left today' : `${left} of ${total} habits left today`;

    const streakText = (habit) => {
        const n = currentStreakOf(habit, habitData[habit.id], todayKey);
        if (isToday && !isDue(habit, day) && !done(habit, day)) return n ? `Day off, ${n} in a row` : 'Day off';
        if (n > 1 && habit.schedule) return `${n} in a row`; // not always days in a row
        return !n ? 'Start a new chain today' : n === 1 ? '1 day so far' : `${n} days in a row`;
    };

    const wheel = (key) => {
        const list = habitsOn(key);
        if (!list.length) return 'var(--rest)';
        const slice = 100 / list.length;
        return `conic-gradient(${list.map((h, i) => `${done(h, key) ? h.color : isDue(h, key) ? 'var(--empty)' : 'var(--rest)'} ${i * slice}% ${(i + 1) * slice}%`).join(', ')})`;
    };

    const summary = () => {
        const keys = year ? months.flatMap(m => m.days.map(d => d.key)) : Array.from({ length: 365 }, (_, i) => addDays(todayKey, -i));
        const when = year ? `in ${year}` : 'in the last year';
        if (picked) {
            const total = keys.filter(key => done(picked, key)).length;
            const days = habitData[picked.id] || {};
            const counted = year ? Object.fromEntries(keys.map(key => [key, days[key]])) : days;
            return `${picked.name}: ${plural(total, 'day')} ${when}. Longest chain${year ? ' that year' : ''}, ${plural(longestStreakOf(picked, counted, todayKey), 'day')}.`;
        }
        const full = keys.filter(key => counted(key).length > 0 && counted(key).every(h => done(h, key))).length;
        return `${plural(full, 'day')} ${when} with every habit done.`;
    };

    // On phones the names and the years are swipeable rows: bring the chosen one into view.
    const showInRow = (button) => {
        const row = button.parentElement;
        const left = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
        row.scrollTo({ left, behavior: isCalm() ? 'auto' : 'smooth' });
    };

    const pickHabit = (e, id) => {
        setPickedId(id);
        showInRow(e.currentTarget);
    };

    const openPastDay = (key) => {
        setOpenDay(key === todayKey ? null : key);
        stopConfetti();
        setFocusKey(key);
        focusTitle(); // reads out the day that opened
        window.scrollTo({ top: 0, behavior: isCalm() ? 'auto' : 'smooth' });
    };

    // The year is a single tab stop; arrow keys move between days.
    const moveFocus = (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        const key = e.target.dataset.day;
        if (!step || !key) return;
        e.preventDefault();
        const next = monthsRef.current.querySelector(`[data-day="${addDays(key, step)}"]`);
        if (next) {
            setFocusKey(next.dataset.day);
            next.focus();
        }
    };

    const dayButton = ({ key, left: atLeft, right: atRight }, lead, index) => {
        const place = index === 0 ? { gridColumnStart: lead + 1 } : {};
        if (key > todayKey) return <span key={key} className="tk-day tk-off" style={place} />;
        const on = picked && done(picked, key);
        const names = ['tk-day'];
        const linked = picked && chainDays.has(key);
        if (linked && key < todayKey && chainDays.has(addDays(key, 1))) {
            names.push(atRight ? 'tk-next tk-end' : 'tk-next');
            if (!on || !done(picked, addDays(key, 1))) names.push('tk-thin');
        }
        if (linked && atLeft && chainDays.has(addDays(key, -1))) names.push(on && done(picked, addDays(key, -1)) ? 'tk-prev' : 'tk-prev tk-thin-prev');
        if (picked && !on) names.push(linked ? 'tk-over' : isDue(picked, key) ? 'tk-miss' : 'tk-miss tk-rest');
        const expected = counted(key).length;
        const what = picked ? (on ? 'done' : isDue(picked, key) ? 'not done' : daysOn(picked.schedule, key) === PAUSED ? 'paused' : 'day off')
            : expected ? `${habitsOn(key).filter(h => done(h, key)).length} of ${expected} done` : 'day off';
        return (
            <button
                key={key}
                type="button"
                data-day={key}
                className={names.join(' ')}
                style={{ ...place, '--fill': picked ? (linked ? picked.color : 'var(--empty)') : wheel(key) }}
                tabIndex={key === tabKey ? 0 : -1}
                aria-pressed={key === day}
                aria-label={`${longDay(key)}, ${what}`}
                onClick={() => openPastDay(key)}
            />
        );
    };

    const ready = loadState === 'ready';

    return (
        <div className="tk">
            <TopBar page="tracker" onNavigate={onNavigate} onLogout={onLogout} />
            <main>
                <div className="tk-glow">
                    <div className="tk-head">
                        <h1 tabIndex={-1}>{longDay(day)}</h1>
                        {ready && habits.length > 0 && (
                            <p>
                                <span aria-live="polite">{status}</span>
                                {!isToday && <React.Fragment> <button type="button" className="tk-back" onClick={() => { setOpenDay(null); setFocusKey(null); focusTitle(); }}>Back to today</button></React.Fragment>}
                            </p>
                        )}
                    </div>
                    {saveProblem && (
                        <div className="tk-problem" role="alert">
                            <p>{saveProblem === 'session'
                                ? 'You were signed out, so your latest changes aren\u2019t saved. Log in again, then redo them.'
                                : saveProblem !== 'retry' ? <React.Fragment>That tick isn’t saved, because your account is full. It holds {saveProblem.toLocaleString('en-US')} ticked days, and all of those are safe. <a href={`${SITE}contact.html`}>Contact us</a> and we’ll sort it out.</React.Fragment>
                                : 'Your latest changes aren\u2019t saved yet. Check your connection and keep this page open.'}</p>
                            {saveProblem === 'session'
                                ? <button type="button" className="tk-btn tk-small" onClick={onLogout}>Log in again</button>
                                : saveProblem === 'retry' && <button type="button" className="tk-btn tk-small" onClick={onRetrySave}>Try again</button>}
                        </div>
                    )}
                    <div className="tk-panel">
                        {!ready && <LoadNote loadState={loadState} onRetryLoad={onRetryLoad} />}
                        {ready && habits.length === 0 && <FirstHabit onSave={onSaveHabits} />}
                        {ready && habits.length > 0 && (
                            <React.Fragment>
                                {ticks === 0 && isToday && active.length > 0 && <p className="tk-how">{active.length === 1 ? 'Done it today? Tap the circle.' : 'Done one today? Tap its circle.'}</p>}
                                {locked && <p className="tk-locked">Earlier years can’t be changed.</p>}
                                {shown.length > 0 && <ul className={`tk-dabs${shown.length > 4 ? ' tk-many' : ''}${shown.length === 1 ? ' tk-one' : ''}`} style={{ '--n': Math.min(shown.length, MAX_HABITS) }}>
                                    {shown.map((habit, i) => {
                                        const on = done(habit, day);
                                        const next = (i + 1) % MAX_HABITS ? shown[i + 1] : null; // a new row starts after six
                                        return (
                                            <li key={habit.id} className={on && next && done(next, day) ? 'tk-linked' : ''} style={{ '--c': habit.color, '--next': next ? next.color : habit.color }}>
                                                <button type="button" className={`tk-dab${isDue(habit, day) ? '' : ' tk-dab-off'}`} aria-pressed={on} aria-disabled={locked || undefined} aria-label={`${habit.name}, done ${isToday ? 'today' : longDay(day)}`} onClick={(e) => !locked && tick(habit, e.currentTarget)}>
                                                    <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6 17l7 7L26 9" /></svg>
                                                </button>
                                                <h2>{habit.name}</h2>
                                                <p className={isToday && reached(habit) ? 'tk-reached' : undefined}>{streakText(habit)}</p>
                                            </li>
                                        );
                                    })}
                                </ul>}
                                <div className={firstTickToday || cheers.length ? 'tk-next-up' : undefined}>
                                    <div role="status">
                                        {firstTickToday && (
                                            <React.Fragment>
                                                <h2>That’s your first dot!</h2>
                                                <p>Come back {next} to link the next one. Did it yesterday too? Pick that day in the year below and tick it.</p>
                                            </React.Fragment>
                                        )}
                                        {cheers.map(m => (
                                            <div key={m.length} className={`tk-cheer${m.length >= 365 ? ' tk-cheer-year' : m.length >= 100 ? ' tk-cheer-big' : ''}`}>
                                                <h2>{listNames(m.names)}: {m.length} in a row!</h2>
                                                <p>{m.note}</p>
                                            </div>
                                        ))}
                                    </div>
                                    {firstTickToday && (
                                        <React.Fragment>
                                            <Reminders title="Want a daily nudge?" csrfToken={csrfToken} />
                                            {!isInstalled() && (
                                                <React.Fragment>
                                                    <h3>Make it easy to come back</h3>
                                                    <InstallHelp />
                                                </React.Fragment>
                                            )}
                                        </React.Fragment>
                                    )}
                                </div>
                                <div className="tk-actions">
                                    {active.length < MAX_HABITS && habits.length < MAX_KEPT && <button type="button" className="tk-btn tk-line" onClick={() => setDialog('add')}>Add a habit</button>}
                                    <button type="button" className="tk-btn tk-line" onClick={() => setDialog('edit')}>Edit habits</button>
                                </div>
                                {paused.length > 0 && isToday && <p className="tk-paused-note">Paused: {paused.map(h => h.name).join(', ')}. Resume in “Edit habits”.</p>}
                            </React.Fragment>
                        )}
                    </div>
                </div>
                {ready && habits.length > 0 && (
                    <section className="tk-wrap tk-year" aria-labelledby="tk-year-title">
                        <div className="tk-year-head">
                            <h2 id="tk-year-title">{year ? `Your ${year} in dots` : 'Your year of dots'}</h2>
                            {years.length > 0 && (
                                <div className="tk-years" role="group" aria-label="Show year">
                                    {[null, ...years].map(y => <button key={y || 'last'} type="button" aria-pressed={year === y} onClick={(e) => { setYear(y); showInRow(e.currentTarget); }}>{y || 'Last 12 months'}</button>)}
                                </div>
                            )}
                        </div>
                        <div className="tk-pick" role="group" aria-label="Show habits">
                            {habits.length > 1 && (
                                <button type="button" aria-pressed={!picked} style={{ '--c': `conic-gradient(${(active.length ? active : paused).map((h, i, all) => `${h.color} ${i * 100 / all.length}% ${(i + 1) * 100 / all.length}%`).join(', ')})` }} onClick={(e) => pickHabit(e, null)}>All habits</button>
                            )}
                            {[...active, ...paused].map(h => (
                                <button key={h.id} type="button" aria-pressed={picked === h} style={{ '--c': h.color }} onClick={(e) => pickHabit(e, h.id)}>{h.name}{isPaused(h) && ' (paused)'}</button>
                            ))}
                        </div>
                        <div className="tk-months" ref={monthsRef} onKeyDown={moveFocus}>
                            {months.map(m => (
                                <div key={m.start}>
                                    <h3>{formatDay(m.start, { month: 'long' })}</h3>
                                    <div className="tk-days">{m.days.map((d, i) => dayButton(d, m.lead, i))}</div>
                                </div>
                            ))}
                        </div>
                        <p className="tk-sum">{summary()}</p>
                        <p className="tk-tip">{year ? 'Pick any day to see it above. Earlier years can’t be changed.' : 'Missed ticking something off? Pick any day to open it above.'}</p>
                    </section>
                )}
            </main>
            <Footer />
            {dialog && (
                <HabitDialog
                    mode={dialog}
                    habits={habits}
                    habitData={habitData}
                    todayKey={todayKey}
                    onClose={() => setDialog(null)}
                    onSave={(changes) => { onSaveHabits(changes); setDialog(null); }}
                />
            )}
        </div>
    );
};

// ====================================================================
// STATISTICS SCREEN
// ====================================================================
const PERIODS = [[7, '7 days'], [30, '30 days'], [365, 'Year']];

const Statistics = ({ habits, habitData, loadState, onRetryLoad, onNavigate, onLogout }) => {
    const [length, setLength] = useState(30);
    const todayKey = localDayKey();
    const keys = Array.from({ length }, (_, i) => addDays(todayKey, -i)); // today counts as one of the days
    const rows = [...habits.filter(h => !isPaused(h)), ...habits.filter(isPaused)].map(h => {
        const days = habitData[h.id] || {};
        const due = keys.filter(key => isDue(h, key));
        const done = due.filter(key => days[key]).length;
        return {
            ...h, done, due: due.length,
            share: due.length ? done / due.length : 0,
            extra: keys.filter(key => days[key]).length - done, // ticked on days off
            current: currentStreakOf(h, days, todayKey),
            longest: longestStreakOf(h, days, todayKey),
            total: Object.values(days).filter(Boolean).length,
        };
    });
    const done = rows.reduce((sum, r) => sum + r.done, 0);
    const extra = rows.reduce((sum, r) => sum + r.extra, 0);
    const due = rows.reduce((sum, r) => sum + r.due, 0);
    const percent = due ? Math.round(done / due * 100) : 0;
    const going = rows.filter(r => !isPaused(r));
    const top = Math.max(0, ...going.map(r => r.share));
    const strongest = going.filter(r => r.share === top);
    const ready = loadState === 'ready';

    return (
        <div className="tk">
            <TopBar page="statistics" onNavigate={onNavigate} onLogout={onLogout} />
            <main className="tk-glow">
                <div className="tk-head">
                    <h1 tabIndex={-1}>{length === 365 ? 'Your last year' : `Your last ${length} days`}</h1>
                    {ready && rows.length > 0 && (
                        <p aria-live="polite">
                            {plural(done + extra, 'dot')} filled in, {percent}% of what you set out to do.
                            {going.length > 1 && top > 0 && strongest.length === 1 && ` ${strongest[0].name} is your strongest.`}
                        </p>
                    )}
                    <div className="tk-periods" role="group" aria-label="Time period">
                        {PERIODS.map(([days, label]) => <button key={days} type="button" aria-pressed={length === days} onClick={() => setLength(days)}>{label}</button>)}
                    </div>
                </div>
                <div className="tk-panel">
                    {!ready && <LoadNote loadState={loadState} onRetryLoad={onRetryLoad} />}
                    {ready && rows.length === 0 && (
                        <div className="tk-note">
                            <h2>Nothing to count yet</h2>
                            <p>Add a habit and tick it off, and your progress shows up here.</p>
                            <button type="button" className="tk-btn" onClick={() => onNavigate('tracker')}>Go to the tracker</button>
                        </div>
                    )}
                    {ready && rows.length > 0 && (
                        <ul className="tk-bars">
                            {rows.map(r => (
                                <li key={r.id} style={{ '--c': r.color }}>
                                    <div className="tk-bar-top"><h2>{r.name}{isPaused(r) && ' (paused)'}</h2><strong>{r.due ? `${Math.round(r.share * 100)}%` : '–'}</strong></div>
                                    <div className="tk-bar"><i style={{ width: `${r.share * 100}%` }} /></div>
                                    <dl>
                                        <div><dt>Done</dt><dd>{r.done} of {plural(r.due, 'day')}{r.extra > 0 && `, plus ${r.extra}`}</dd></div>
                                        <div><dt>Current chain</dt><dd>{plural(r.current, 'day')}</dd></div>
                                        <div><dt>Longest chain</dt><dd>{plural(r.longest, 'day')}</dd></div>
                                        <div><dt>All time</dt><dd>{plural(r.total, 'day')}</dd></div>
                                    </dl>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </main>
            <Footer />
        </div>
    );
};

// ====================================================================
// SETTINGS SCREEN
// ====================================================================
const postJSON = async (url, body) => {
    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    let result = {};
    try { result = await response.json(); } catch (err) { /* handled below */ }
    if (response.status === 401 || response.status === 403) throw new Error('You were signed out. Log out, log in again, then retry.');
    if (!response.ok || !result.success) throw new Error(result.error || 'Something went wrong on our side. Try again in a minute.');
    return result;
};

const problemText = (err) => (err instanceof TypeError ? 'We couldn’t reach the server. Check your connection and try again.' : err.message);

const countDays = (habitData) => Object.values(habitData || {}).reduce((sum, days) => sum + Object.values(days || {}).filter(Boolean).length, 0);

// Turns a downloaded file back into habits. Restoring replaces everything,
// so anything that doesn't look right is refused before it gets that far.
const readBackup = async (file) => {
    const text = await file.text();
    const wrongFile = new Error('This doesn’t look like a ChainOfDots file. Choose a CSV or JSON file you downloaded from here.');
    let habits = [];
    const habitData = {};

    if (file.name.toLowerCase().endsWith('.csv')) {
        Papa.parse(text, { header: true, skipEmptyLines: true }).data.forEach(row => {
            const id = row['Habit ID'];
            if (!id) return;
            if (!habitData[id]) {
                habits.push({ id, name: row['Habit Name'] });
                habitData[id] = {};
            }
            if (row['Date'] && row['Completed'] === 'true') habitData[id][row['Date']] = true;
        });
    } else {
        let data;
        try { data = JSON.parse(text); } catch (err) { throw wrongFile; }
        if (!data || !Array.isArray(data.habits) || !data.habitData || typeof data.habitData !== 'object') throw wrongFile;
        habits = data.habits;
        Object.assign(habitData, data.habitData);
    }

    const goodHabits = habits.length > 0 && habits.every(h => h && h.id && typeof h.name === 'string' && h.name.trim());
    const goodDates = Object.values(habitData).every(days => days && typeof days === 'object' && Object.keys(days).every(key => /^\d{4}-\d{2}-\d{2}$/.test(key)));
    const goodDays = habits.every(({ schedule }) => !schedule || (Array.isArray(schedule) && schedule.length > 0 && schedule.every(part => Array.isArray(part) && typeof part[0] === 'string' && /^[01]{7}$/.test(part[1]))));
    if (!goodHabits || !goodDates || !goodDays) throw wrongFile;
    if (file.name.toLowerCase().endsWith('.csv')) {
        // CSV doesn't say which habits were paused, but puts those last
        habits = habits.map((h, i) => (i < MAX_HABITS ? h : { ...h, schedule: withDays(null, localDayKey(), PAUSED) }));
    }
    const going = habits.filter(h => !isPaused(h)).length;
    if (going > MAX_HABITS || habits.length > MAX_KEPT) throw new Error(`This file has ${going} habits, and the limit is ${MAX_HABITS}.`);
    return { habits: withColors(habits), habitData };
};

const ConfirmDialog = ({ title, children, action, busyLabel, danger, onConfirm, onClose }) => {
    const ref = useDialog();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            await onConfirm();
        } catch (err) {
            setError(problemText(err));
            setBusy(false);
        }
    };
    return (
        <dialog ref={ref} className="tk-dialog" aria-labelledby="tk-confirm-title" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
            <form onSubmit={submit}>
                <h2 id="tk-confirm-title">{title}</h2>
                {children}
                {error && <p className="tk-error" role="alert">{error}</p>}
                <div className="tk-dialog-actions">
                    <button type="button" className="tk-btn tk-line" disabled={busy} onClick={onClose}>Cancel</button>
                    <button type="submit" className={`tk-btn${danger ? ' tk-danger' : ''}`} disabled={busy}>{busy ? busyLabel : action}</button>
                </div>
            </form>
        </dialog>
    );
};

const Settings = ({ email, kept, onKept, csrfToken, habits, habitData, loadState, onSaveNow, onReload, onDeleted, onNavigate, onLogout }) => {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [again, setAgain] = useState('');
    const [passwordNote, setPasswordNote] = useState({});
    const [saving, setSaving] = useState(false);
    const [backup, setBackup] = useState(null);
    const [backupNote, setBackupNote] = useState({});
    const [deleting, setDeleting] = useState(false);
    const [deletePassword, setDeletePassword] = useState('');

    const changePassword = async (e) => {
        e.preventDefault();
        if (next !== again) {
            setPasswordNote({ again: 'The two new passwords don’t match.' });
            return;
        }
        setPasswordNote({});
        setSaving(true);
        try {
            await postJSON('api/account.php?action=change_password', { current_password: current, new_password: next, csrf_token: csrfToken });
            setCurrent(''); setNext(''); setAgain('');
            setPasswordNote({ good: 'Password changed.' });
        } catch (err) {
            setPasswordNote({ bad: problemText(err) });
        } finally {
            setSaving(false);
        }
    };

    const [keepNote, setKeepNote] = useState('');
    const [keepBusy, setKeepBusy] = useState(false);
    const changeKeep = async (keep) => {
        setKeepNote('');
        setKeepBusy(true);
        try {
            await onSaveNow(); // the reply brings a new token, so finish with the old one
            const result = await postJSON('api/auth.php?action=keep', { keep, csrf_token: csrfToken });
            onKept(result.kept, result.csrf_token);
        } catch (err) {
            setKeepNote(problemText(err));
        } finally {
            setKeepBusy(false);
        }
    };

    // Make sure the file includes the latest ticks.
    const download = async (format) => {
        await onSaveNow();
        window.location.href = `api/data.php?action=export&format=${format}`;
    };

    const chooseFile = async (e) => {
        const file = e.target.files[0];
        e.target.value = ''; // so the same file can be chosen again
        if (!file) return;
        setBackupNote({});
        try {
            setBackup(await readBackup(file));
        } catch (err) {
            setBackupNote({ bad: err.message });
        }
    };

    const restore = async () => {
        await onSaveNow();
        await postJSON('api/data.php?action=import', { data: backup, csrf_token: csrfToken });
        await onReload();
        setBackupNote({ good: `Restored ${plural(backup.habits.length, 'habit')} and ${plural(countDays(backup.habitData), 'ticked day')}.` });
        setBackup(null);
    };

    const deleteAccount = async () => {
        await postJSON('api/account.php?action=delete_account', { password: deletePassword, csrf_token: csrfToken });
        onDeleted();
    };

    return (
        <div className="tk">
            <TopBar page="settings" onNavigate={onNavigate} onLogout={onLogout} />
            <main className="tk-wrap tk-settings">
                <h1 tabIndex={-1}>Settings</h1>
                <p className="tk-who">Logged in as <strong>{email}</strong></p>

                <section>
                    <div><h2>This device</h2></div>
                    <div>
                        <KeepLoggedIn checked={kept} onChange={changeKeep} disabled={keepBusy} />
                        {keepNote && <p className="tk-error" role="alert">{keepNote}</p>}
                        {!isInstalled() && (
                            <React.Fragment>
                                <h3 className="tk-gap">Add to home screen</h3>
                                <p>Opens like an app, with its own icon.</p>
                                <InstallHelp />
                            </React.Fragment>
                        )}
                    </div>
                </section>

                <section>
                    <div><h2>Emails</h2></div>
                    <div><Reminders title="Daily reminder" csrfToken={csrfToken} /></div>
                </section>

                <section>
                    <div><h2>Password</h2></div>
                    <form onSubmit={changePassword}>
                        <Field id="current-password" label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
                        <Field id="new-password" label="New password" hint="At least 8 characters." type="password" autoComplete="new-password" minLength={8} value={next} onChange={(e) => setNext(e.target.value)} required />
                        <Field id="confirm-password" label="New password again" type="password" autoComplete="new-password" value={again} error={passwordNote.again} onChange={(e) => setAgain(e.target.value)} required />
                        {passwordNote.bad && <p className="tk-error" role="alert">{passwordNote.bad}</p>}
                        {passwordNote.good && <p className="tk-good" role="status">{passwordNote.good}</p>}
                        <button type="submit" className="tk-btn" disabled={saving}>{saving ? 'Changing…' : 'Change password'}</button>
                    </form>
                </section>

                <section>
                    <div><h2>Your data</h2></div>
                    <div>
                        <h3>Download a copy</h3>
                        <p>JSON keeps everything, including colors, chosen days and pauses, so it’s the best backup. CSV opens in a spreadsheet.</p>
                        <div className="tk-row">
                            <button type="button" className="tk-btn" onClick={() => download('json')}>Download JSON</button>
                            <button type="button" className="tk-btn tk-line" onClick={() => download('csv')}>Download CSV</button>
                        </div>
                        <h3>Restore from a file</h3>
                        <p>This replaces the habits you have now. You’ll see what’s in the file before anything changes.</p>
                        <div className="tk-row">
                            <input type="file" id="import-file" className="tk-hidden" accept=".csv,.json" disabled={loadState !== 'ready'} onChange={chooseFile} />
                            <label htmlFor="import-file" className="tk-btn tk-line">Choose a file</label>
                        </div>
                        {backupNote.bad && <p className="tk-error" role="alert">{backupNote.bad}</p>}
                        {backupNote.good && <p className="tk-good" role="status">{backupNote.good}</p>}
                    </div>
                </section>

                <section>
                    <div><h2>Delete account</h2></div>
                    <div>
                        <p>This deletes your account, your habits and every ticked day. It can’t be undone, so download a copy first if you might want it.</p>
                        <button type="button" className="tk-btn tk-danger" onClick={() => { setDeletePassword(''); setDeleting(true); }}>Delete my account</button>
                    </div>
                </section>
            </main>
            <Footer />

            {backup && (
                <ConfirmDialog title="Replace your habits?" action="Replace my habits" busyLabel="Replacing…" danger={habits.length > 0} onConfirm={restore} onClose={() => setBackup(null)}>
                    <p>This file has {plural(backup.habits.length, 'habit')} and {plural(countDays(backup.habitData), 'ticked day')}: {backup.habits.map(h => h.name + (isPaused(h) ? ' (paused)' : '')).join(', ')}.</p>
                    {habits.length > 0 && <p>Your current {plural(habits.length, 'habit')} and {plural(countDays(habitData), 'ticked day')} will be deleted for good.</p>}
                </ConfirmDialog>
            )}
            {deleting && (
                <ConfirmDialog title="Delete your account?" action="Delete my account" busyLabel="Deleting…" danger onConfirm={deleteAccount} onClose={() => setDeleting(false)}>
                    <p>Your account, {plural(habits.length, 'habit')} and {plural(countDays(habitData), 'ticked day')} will be deleted for good.</p>
                    <Field id="delete-password" label="Enter your password to confirm" type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} required autoFocus />
                </ConfirmDialog>
            )}
        </div>
    );
};

const HabitTracker = () => {
    const [isLoggedIn, setIsLoggedIn] = useState(false);
    const [email, setEmail] = useState('');
    const [csrfToken, setCsrfToken] = useState('');
    const [kept, setKept] = useState(false); // stays logged in on this device
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState('tracker');
    const [loadState, setLoadState] = useState('loading'); // 'loading', 'ready' or 'error'
    const [saveProblem, setSaveProblem] = useState(null); // null, 'retry', 'session', or the limit if the account is full
    const [notice, setNotice] = useState(''); // shown on the log in screen
    const [habits, setHabits] = useState([]);
    const [habitData, setHabitData] = useState({});

    // Check authentication status on mount
    useEffect(() => {
        const checkAuth = async () => {
            try {
                const response = await fetch('api/auth.php?action=check');
                const data = await response.json();

                if (data.loggedIn) {
                    setIsLoggedIn(true);
                    setEmail(data.user.email);
                    setCsrfToken(data.csrf_token);
                    setKept(data.kept);
                    await loadData(data.user.email);
                }
            } catch (err) {
                console.error('Auth check failed:', err);
            } finally {
                setLoading(false);
            }
        };

        checkAuth();
    }, []);

    // ----------------------------------------------------------------
    // LOADING AND SAVING
    // ----------------------------------------------------------------
    const data = React.useRef({ habits: [], habitData: {} }); // what is on screen
    const pending = React.useRef([]);                         // changes the server hasn't confirmed
    const newIds = React.useRef({});                          // our names for new habits -> real IDs
    const queue = React.useRef(Promise.resolve());
    const saveTimer = React.useRef(null);
    const latest = React.useRef({});
    latest.current = { email, csrfToken, canSave: isLoggedIn && loadState === 'ready' };

    const show = (next) => {
        data.current = next;
        setHabits(next.habits);
        setHabitData(next.habitData);
    };

    // One request at a time, so an older answer can't land after a newer one.
    const inTurn = (work) => {
        queue.current = queue.current.then(work);
        return queue.current;
    };

    const change = (changes) => {
        show(applyChanges(data.current, changes));
        // Only the last tick for a day matters
        const replaced = (p) => p.type === 'tick' && changes.some(c => c.type === 'tick' && c.habit === p.habit && c.date === p.date);
        pending.current = [...pending.current.filter(p => !replaced(p)), ...changes];
        clearTimeout(saveTimer.current);
        saveTimer.current = setTimeout(saveNow, 500);
    };

    // Get the server's copy. If the first load fails, never fall back to blank
    // habits. A quiet refresh that fails changes nothing.
    const load = async (quiet) => {
        try {
            const response = await fetch('api/data.php?action=load');
            if (quiet && response.status === 401) {
                endedElsewhere();
                return;
            }
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error(result.error || 'Failed to load data');
            }
            if (result.email !== latest.current.email) {
                if (latest.current.email) endedElsewhere(); // another account logged in
                return;
            }

            // Habits added on this page keep the ID they have on screen
            const ours = Object.fromEntries(Object.entries(newIds.current).map(([name, id]) => [id, name]));
            const stored = (result.data.habits || []).map(h => ({ ...h, id: ours[h.id] || h.id }));
            const habitData = Object.fromEntries(Object.entries(result.data.habitData || {}).map(([id, days]) => [ours[id] || id, days]));
            const habits = withColors(stored);

            // Keep anything ticked while this was loading
            show(applyChanges({ habits, habitData }, pending.current));
            if (!quiet) setSaveProblem(null);
            setLoadState('ready');

            // Store colors picked by withColors, or they'd move when habits do
            const recolored = habits.filter((h, i) => h.color !== stored[i].color);
            if (recolored.length > 0) change(recolored.map(h => ({ type: 'edit', habit: h.id, color: h.color })));
        } catch (err) {
            console.error('Failed to load data:', err);
            if (!quiet) setLoadState('error');
        }
    };

    // Whose habits to expect is noted right away: a fast answer can arrive before the
    // screen has caught up, and would be taken for another account's.
    const loadData = (user) => {
        latest.current = { ...latest.current, email: user };
        return inTurn(() => load(false));
    };

    const send = async () => {
        let behind = false;
        let limit = null;
        while (pending.current.length > 0) {
            const { csrfToken, canSave } = latest.current;
            if (!canSave || !csrfToken) return;

            const batch = pending.current.slice(0, 500);
            const real = (id) => newIds.current[id] || id;
            const changes = batch.map(c => (c.type === 'add' ? c
                : c.type === 'order' ? { ...c, habits: c.habits.map(real) }
                : { ...c, habit: real(c.habit) }));
            const body = JSON.stringify({ changes, csrf_token: csrfToken });
            try {
                const response = await fetch('api/data.php?action=change', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    // Lets a save finish while the page closes. Browsers cap these at 64KB.
                    keepalive: new Blob([body]).size < 60000,
                });
                if (response.status === 401 || response.status === 403) {
                    setSaveProblem('session');
                    return;
                }
                const result = await response.json();
                if (!response.ok || !result.success) {
                    throw new Error(result.error || 'Failed to save data');
                }
                Object.assign(newIds.current, result.newIds);
                pending.current = pending.current.filter(c => !batch.includes(c));
                behind = behind || result.behind;
                limit = result.limit || limit;
                setSaveProblem(limit);
            } catch (err) {
                console.error('Failed to save data:', err);
                setSaveProblem('retry');
                return;
            }
        }
        if (behind) await load(true); // a habit was deleted on another device, or a tick didn't fit
    };

    const saveNow = () => inTurn(send);

    // Logged out, or into another account, from another tab or after an hour away
    const endedElsewhere = () => {
        if (pending.current.length > 0) {
            setSaveProblem('session');
            return;
        }
        setNotice('You were logged out to keep your account safe. Log in to carry on.');
        clearSession();
    };

    // Save right away if the page is hidden or closed. Coming back to it, or back
    // online, send what's waiting and then fetch what other devices changed.
    useEffect(() => {
        let last = 0;
        const refresh = () => {
            if (document.visibilityState !== 'visible' || !latest.current.canSave) return;
            if (Date.now() - last < 1000) return; // showing a tab fires two events
            last = Date.now();
            inTurn(async () => {
                await send();
                if (pending.current.length === 0 && latest.current.canSave) await load(true);
            });
        };
        const onVisibility = () => (document.visibilityState === 'hidden' ? saveNow() : refresh());
        document.addEventListener('visibilitychange', onVisibility);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('online', refresh);
        };
    }, []);

    const toggleDay = (habitId, dateStr) => {
        const done = !(data.current.habitData[habitId] || {})[dateStr];
        change([{ type: 'tick', habit: habitId, date: dateStr, done }]);
    };

    const clearSession = () => {
        setIsLoggedIn(false);
        setEmail('');
        setCsrfToken('');
        show({ habits: [], habitData: {} });
        pending.current = [];
        newIds.current = {};
        clearTimeout(saveTimer.current);
        setLoadState('loading');
        setSaveProblem(null);
        window.scrollTo(0, 0);
    };

    const logout = async () => {
        try {
            await saveNow();
            await fetch('api/auth.php?action=logout', {
                method: 'POST',
            });
        } catch (err) {
            console.error('Logout failed:', err);
        } finally {
            setNotice('');
            clearSession();
        }
    };

    const handleLogin = (user, token, keep) => {
        setKept(keep);
        setIsLoggedIn(true);
        setEmail(user);
        setCsrfToken(token);
        setCurrentPage('tracker');
        setLoadState('loading');
        loadData(user);
    };

    // Name the browser tab after the screen, and move to its heading when it
    // changes. Not on the first load: the browser starts at the top by itself.
    const screenName = !isLoggedIn ? 'Log in' : PAGES.find(([id]) => id === currentPage)[1];
    const seenScreen = React.useRef(null);
    useEffect(() => {
        if (loading) return;
        document.title = `${screenName} - ChainOfDots`;
        if (seenScreen.current && isLoggedIn) focusTitle();
        seenScreen.current = screenName;
    }, [screenName, loading]);

    const handleNavigate = (page) => {
        setCurrentPage(page);
        window.scrollTo(0, 0);
    };

    if (loading) {
        return (
            <div className="tk"><p className="tk-note" role="status">Loading…</p></div>
        );
    }

    if (!isLoggedIn) {
        return <LoginScreen onLogin={handleLogin} notice={notice} />;
    }

    const retryLoad = () => { setLoadState('loading'); loadData(email); };
    const shared = { habits, habitData, loadState, onRetryLoad: retryLoad, onNavigate: handleNavigate, onLogout: logout };

    if (currentPage === 'statistics') return <Statistics {...shared} />;

    if (currentPage === 'settings') {
        return (
            <Settings
                {...shared}
                email={email}
                kept={kept}
                onKept={(keep, token) => { setKept(keep); setCsrfToken(token); }}
                csrfToken={csrfToken}
                onSaveNow={saveNow}
                onReload={() => { pending.current = []; return loadData(email); }} // the restored file replaces everything
                onDeleted={() => { setNotice('Your account and all its data have been deleted.'); clearSession(); }}
            />
        );
    }

    return (
        <Tracker
            {...shared}
            csrfToken={csrfToken}
            saveProblem={saveProblem}
            onToggle={toggleDay}
            onSaveHabits={change}
            onRetrySave={saveNow}
        />
    );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<HabitTracker />);
