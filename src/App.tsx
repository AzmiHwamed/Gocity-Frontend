import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useTripCardImage } from './cityPhoto';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ItineraryDay } from './ItineraryDay';
import { ActivityPhoto } from './ActivityPhoto';
import { BarChart3, Bell, Menu, X, BookOpen, CalendarDays, ChevronRight, Compass, Copy, Hotel, LogOut, MapPin, Plus, Search, Sparkles, UserRound, Users, Wallet, Footprints, TrainFront, Car, Check, Clock3, SlidersHorizontal, Heart, Plane, Pencil, Ticket, Trash2 } from 'lucide-react';
import { api, assetUrl, clearSession, saveSession, signOutEverywhere } from './api';
import { ContinueWithTraveler, useTravelerCoreSso } from './TravelerCoreSession';
import { ProgrammeCostNote, SidebarTokenButton, TokenBadge, TokensPage, walletChanged } from './TokenWallet';
import { showToast } from './ToastHost';
import { canEdit, roleOf, type Activity, type OrganizationProgram, type Trip, type User } from './types';
import { TripWorkspace, type WorkspaceTab } from './TripWorkspace';
import { TripActivityEditor } from './TripActivityEditor';
import { Experience } from './ExperienceDetail';
import { InvitationInbox } from './InvitationInbox';
import './invitations.css';
import './discover-ui.css';
import './hotel-picker.css';
import { HotelPicker } from './HotelPicker';
import { CityPicker } from './CityPicker';
import { useCitySuggestions } from './useCitySuggestions';
import { TripHotelEditor } from './TripHotelEditor';
import { InviteJoin, Notifications, Profile, Splash, Welcome } from './FlowScreens';
import { subscribeToNotifications } from './realtime';

/** Sidebar footer circle: the profile photo (GoCity avatar, else the SmartTravel photo), or the initials when there is none or it fails to load. */
function SideAvatar({ user }: { user: User }) { const photoUrl = user.avatar?.url || user.sharedPhotoUrl; const [failed, setFailed] = useState(false); useEffect(() => setFailed(false), [photoUrl]); return <Link className="avatar" to="/profile">{photoUrl && !failed ? <img src={assetUrl(photoUrl)} alt="" onError={() => setFailed(true)}/> : <>{user.firstName?.[0]}{user.lastName?.[0]}</>}</Link>; }
function TopBar({ user }: { user: User }) { const [unread, setUnread] = useState(0); const profilePhotoUrl = user.avatar?.url || user.sharedPhotoUrl; useEffect(() => { const load = () => api.notifications().then((items) => setUnread(items.filter((item: any) => !item.readAt).length)).catch(() => undefined); load(); const stop = subscribeToNotifications((item) => { if (!item.readAt) setUnread((count) => count + 1); }); window.addEventListener('gocity:notifications-changed', load); return () => { stop(); window.removeEventListener('gocity:notifications-changed', load); }; }, []); return <header className="app-topbar"><div className="app-topbar-greeting"><span>Good to see you</span><strong>{user.firstName}</strong></div><div className="app-topbar-actions"><TokenBadge /><Link className="app-topbar-notifications" to="/notifications" aria-label={unread ? `${unread} unread notifications` : 'Notifications'}><Bell size={19}/>{unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}</Link><Link className="app-topbar-profile" to="/profile"><span>{profilePhotoUrl ? <img src={assetUrl(profilePhotoUrl)} alt="" /> : <>{user.firstName?.[0]}{user.lastName?.[0]}</>}</span><b>My profile</b></Link></div></header> }
import { DepartureChecklist, ReceiptExpense } from './TripExtras';
import { TripRoute } from './TripRouteMap';
import { PlacePicker, placeFields } from './PlacePicker';
import { FavoriteButton, FavoritesPage, migrateLegacyFavorites } from './Favorites';
import { LegalBanner, LegalLinks, LegalPage } from './Legal';
import { OrganizationDashboard, ProgramCard, ProgramsPage } from './OrganizationPortal';
import { MyProgramsPage } from './MyPrograms';
import { ProgramDetail } from './ProgramDetail';
import { formatDuration } from './OrganizationPortal';
import { ProgramPaymentReturn } from './ProgramPayment';
import { OrganizationSignup } from './OrganizationSignup';
import { TripBookingsPage } from './TripBookingsPage';
import { BookingPage } from './BookingPage';
import { PlaceDetailsToggle } from './PlaceDetails';
import { SocialAuthButtons } from './SocialAuthButtons';
import { AdminDashboard } from './AdminDashboard';
import { CardSkeletons, InlineLoader, PageLoader } from './Loading';
import { setLanguage } from './i18n';

const publicExamples: Trip[] = [
  { id: 101, name: 'Lisbon, slow & sunny', startDate: '2026-06-12', endDate: '2026-06-15', durationDays: 4, travelersCount: 2, budgetPerPerson: 420, totalExpenses: 356, hotelName: 'Baixa House', storyExcerpt: 'A four-day guide for tiled streets, sunset miradouros and small local tables.', coverUrl: 'https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=1200&q=80' },
  { id: 102, name: 'The good side of Rome', startDate: '2026-09-03', endDate: '2026-09-06', durationDays: 4, travelersCount: 3, budgetPerPerson: 540, totalExpenses: 498, hotelName: 'Trastevere', storyExcerpt: 'A walkable weekend, one neighborhood at a time.', coverUrl: 'https://images.unsplash.com/photo-1552832230-c0197dd311b5?auto=format&fit=crop&w=1200&q=80' },
  { id: 103, name: 'Marrakech after hours', startDate: '2026-10-18', endDate: '2026-10-21', durationDays: 4, travelersCount: 2, budgetPerPerson: 390, totalExpenses: 321, hotelName: 'Riad Ksar', storyExcerpt: 'A calm route through gardens, rooftops and the Medina.', coverUrl: 'https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1200&q=80' },
];
const examplesById = (id: string) => publicExamples.find((x) => String(x.id) === id);
const getItems = <T,>(value: T[] | { items: T[] }) => Array.isArray(value) ? value : value.items;
/** Formats against the stored/display currency instead of silently treating every value as EUR. */
const money = (amount?: number, currency = 'EUR') => new Intl.NumberFormat('en', { style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 0 }).format(amount || 0);

/** Shared links (an experience, Discover) send signed-out visitors to sign in; anything else goes to the welcome screen. */
function SignedOutRedirect() { const { pathname } = useLocation(); return <Navigate to={/^\/(experiences|discover)(\/|$)/.test(pathname) ? '/login' : '/welcome'} replace />; }

/** Keep each destination anchored at its header instead of inheriting the previous page's scroll position. */
function RouteScrollReset() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0, left: 0, behavior: 'auto' }); }, [pathname]);
  return null;
}

function App() { const [user, setUser] = useState<User | null>(() => { try { return JSON.parse(localStorage.getItem('gocity_user') || 'null'); } catch { return null; } }); useEffect(() => { if (!localStorage.getItem('gocity_access_token')) return; api.me().then((current) => { localStorage.setItem('gocity_user', JSON.stringify(current)); setUser(current); }).catch(() => { clearSession(); setUser(null); }); }, []); const ssoChecking = useTravelerCoreSso(user, setUser); useEffect(() => { if (user?.preferredLanguage) void setLanguage(user.preferredLanguage); }, [user?.preferredLanguage, user?.id]); if (ssoChecking) return <PageLoader label="Signing you in…" />; return <><RouteScrollReset /><Routes><Route path="/welcome" element={<Splash />} /><Route path="/onboarding" element={<Welcome />} /><Route path="/login" element={<Auth setUser={setUser} />} /><Route path="/register" element={<Auth setUser={setUser} register />} /><Route path="/register-organization" element={<OrganizationSignup />} /><Route path="/verify-email" element={<EmailVerification setUser={setUser} />} /><Route path="/forgot-password" element={<PasswordReset />} /><Route path="/admin/*" element={user?.role === 'admin' ? <AdminDashboard /> : <Navigate to="/login" replace />} /><Route path="/join/:code" element={user ? <InviteJoin /> : <Navigate to="/login" replace />} /><Route path="/privacy" element={<LegalPage kind="privacy-policy" user={user} />} /><Route path="/terms" element={<LegalPage kind="terms" user={user} />} /><Route path="*" element={user ? <Shell user={user} setUser={setUser} /> : <SignedOutRedirect />} /></Routes></> }

function Auth({ setUser, register = false }: { setUser: (u: User) => void; register?: boolean }) { const nav = useNavigate(); const [error, setError] = useState(''); const [accepted, setAccepted] = useState(false); const [busy, setBusy] = useState(false); const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setError(''); setBusy(true); const f = new FormData(e.currentTarget); try { if (register) { await api.register({ firstName: String(f.get('firstName')), lastName: String(f.get('lastName')), email: String(f.get('email')), password: String(f.get('password')), acceptTerms: f.get('acceptTerms') === 'on' }); nav('/verify-email', { state: { email: String(f.get('email')) } }); } else { const session = await api.login(String(f.get('email')), String(f.get('password')), f.get('acceptTerms') === 'on'); saveSession(session); setUser(session.user); nav(session.user.role === 'admin' ? '/admin' : '/trips'); } } catch (err: any) { setError(err.response?.data?.response_error || 'Could not connect to GoCity. Please try again.'); } finally { setBusy(false); } }; return <main className="auth"><Link className="brand" to="/discover"><span>G</span> GoCity</Link><section className="auth-card"><p className="eyebrow">YOUR NEXT STORY STARTS HERE</p><h1>{register ? 'Make travel yours.' : 'Welcome back.'}</h1><p className="muted">{register ? 'Save ideas, shape journeys and plan the details together.' : 'Sign in to get back to your trips.'}</p><ContinueWithTraveler setUser={setUser} acceptTerms={accepted}/><SocialAuthButtons setUser={setUser} acceptTerms={accepted}/><form className="auth-email-form" onSubmit={submit}>{register && <div className="two"><label>First name<input name="firstName" required /></label><label>Last name<input name="lastName" required /></label></div>}<label>Email<input name="email" type="email" placeholder="you@example.com" required /></label><label>Password<input name="password" type="password" minLength={8} placeholder="At least 8 characters" required /></label>{<label className="consent"><input type="checkbox" name="acceptTerms" required checked={accepted} onChange={(e) => setAccepted(e.target.checked)} /><span>I agree to the <Link to="/terms" target="_blank">Terms of Use</Link> and the <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span></label>}{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Continue' : 'Sign in'} <ChevronRight size={18}/></button></form>{!register && <Link className="forgot-link" to="/forgot-password">Forgot your password?</Link>}<p className="auth-switch">{register ? 'Already travelling with us?' : 'New to GoCity?'} <Link to={register ? '/login' : '/register'}>{register ? 'Sign in' : 'Create an account'}</Link></p>{register && <p className="auth-switch auth-organization-link">Do you represent a business? <Link to="/register-organization">Create an organization account</Link></p>}<LegalLinks /></section></main> }

function EmailVerification({ setUser }: { setUser: (u: User) => void }) { const nav = useNavigate(); const { state } = useLocation(); const [email, setEmail] = useState(state?.email || ''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const submit = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); setError(''); setBusy(true); try { const otp = String(new FormData(event.currentTarget).get('otp')); const session = await api.verifyRegistration(email, otp); saveSession(session); setUser(session.user); nav('/trips'); } catch (err: any) { setError(err.response?.data?.response_error || 'That code is invalid or expired.'); } finally { setBusy(false); } }; return <main className="auth"><Link className="brand" to="/discover"><span>G</span> GoCity</Link><section className="auth-card"><p className="eyebrow">ONE LAST STEP</p><h1>Verify your email.</h1><p className="muted">We sent a six-digit activation code to your email. Enter it below to activate your account.</p><form onSubmit={submit}><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label>Verification code<input name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="123456" /></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Verifying…' : 'Verify and continue'} <ChevronRight size={18}/></button></form><p className="auth-switch"><Link to="/register">Use a different email</Link></p></section></main> }

function PasswordReset() { const nav = useNavigate(); const [step, setStep] = useState<1 | 2 | 3>(1); const [email, setEmail] = useState(''); const [resetToken, setResetToken] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const sendCode = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setError(''); try { await api.forgotPassword(email); setStep(2); } catch (err: any) { setError(err.response?.data?.response_error || 'We could not send the verification code.'); } finally { setBusy(false); } }; const verify = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setError(''); try { const code = String(new FormData(e.currentTarget).get('otp')); const response = await api.verifyOtp(email, code); setResetToken(response.resetToken); setStep(3); } catch (err: any) { setError(err.response?.data?.response_error || 'That code is invalid or expired.'); } finally { setBusy(false); } }; const reset = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); const password = String(f.get('password')); if (password !== String(f.get('confirmPassword'))) return setError('The passwords do not match.'); setBusy(true); setError(''); try { await api.resetPassword(resetToken, password); nav('/login'); } catch (err: any) { setError(err.response?.data?.response_error || 'Password reset failed.'); } finally { setBusy(false); } }; return <main className="auth"><Link className="brand" to="/discover"><span>G</span> GoCity</Link><section className="auth-card"><p className="eyebrow">ACCOUNT RECOVERY · STEP {step} OF 3</p><h1>{step === 1 ? 'Reset your password.' : step === 2 ? 'Check your email.' : 'Choose a new password.'}</h1><p className="muted">{step === 1 ? 'Enter your email and we’ll send a six-digit verification code.' : step === 2 ? `Enter the code sent to ${email}.` : 'Use a strong password to protect your saved trips.'}</p>{step === 1 && <form onSubmit={sendCode}><label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="you@example.com" /></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Sending…' : 'Send code'} <ChevronRight size={18}/></button></form>}{step === 2 && <form onSubmit={verify}><label>Six-digit code<input name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="123456" /></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Verifying…' : 'Verify code'} <ChevronRight size={18}/></button></form>}{step === 3 && <form onSubmit={reset}><label>New password<input name="password" type="password" minLength={8} required /></label><label>Confirm password<input name="confirmPassword" type="password" minLength={8} required /></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Reset password'} <ChevronRight size={18}/></button></form>}<p className="auth-switch"><Link to="/login">Back to sign in</Link></p></section></main> }

function Shell({ user, setUser }: { user: User; setUser: (u: User | null) => void }) {
  useEffect(() => { migrateLegacyFavorites(); }, []);
  // Phone navigation: the sidebar becomes a drawer opened from the menu button, and closes after each navigation.
  const [menuOpen, setMenuOpen] = useState(false); const { pathname: shellPath } = useLocation();
  useEffect(() => { setMenuOpen(false); }, [shellPath]);
  const mobileNav = <><button type="button" className="menu-toggle" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}>{menuOpen ? <X size={20}/> : <Menu size={20}/>}</button><div className="menu-overlay" onClick={() => setMenuOpen(false)} aria-hidden="true"/></>;
  // Signs out here and, through TravelerCore, on SmartTravel too.
  const signOut = () => { void signOutEverywhere().finally(() => setUser(null)); };
  const updateUser = (updated: User) => setUser(updated);
  const isOrganization = user.role === 'organization';
  if (user.role === 'admin') return <AdminDashboard />;
  if (location.pathname.match(/^\/payment-result\/?$/)) return <ProgramPaymentReturn />;
  if (location.pathname.match(/^\/programs\/\d+$/)) return <ProgramDetail />;
  if (isOrganization) return <div className={`app-shell${menuOpen ? ' menu-open' : ''}`}>{mobileNav}<aside><Link className="brand" to="/organization"><span>G</span> GoCity</Link><p className="section-title">ORGANIZATION</p><NavLink to="/organization"><BarChart3 size={19}/> Overview</NavLink><NavLink to="/profile"><UserRound size={19}/> Public profile</NavLink><p className="section-title account-title">ACCOUNT</p><NavLink to="/notifications"><Bell size={19}/> Notifications</NavLink><SidebarTokenButton /><div className="side-tip"><Sparkles size={20}/><strong>Make local expertise useful</strong><small>Publish programs and see how travellers use them.</small></div><LegalLinks /><div className="profile"><SideAvatar user={user}/><div><strong>{user.organizationName || `${user.firstName} ${user.lastName}`}</strong><small>Organization</small></div><button onClick={signOut} aria-label="Sign out"><LogOut size={18}/></button></div></aside><main className="page"><TopBar user={user}/><Routes><Route index element={<Navigate to="/organization" replace />} /><Route path="/organization" element={<OrganizationDashboard />} /><Route path="/profile" element={<Profile user={user} setUser={updateUser} />} /><Route path="/tokens" element={<TokensPage />} /><Route path="/notifications" element={<Notifications />} /><Route path="*" element={<Navigate to="/organization" replace />} /></Routes></main></div>;
  return <div className={`app-shell${menuOpen ? ' menu-open' : ''}`}>{mobileNav}<aside><Link className="brand" to="/trips"><span>G</span> GoCity</Link><p className="section-title">TRAVEL</p><NavLink to="/trips"><CalendarDays size={19}/> My trips</NavLink><NavLink to="/booking"><Plane size={19}/> Booking</NavLink><NavLink to="/discover"><Compass size={19}/> Discover</NavLink><NavLink to="/programs"><Sparkles size={19}/> Local programs</NavLink><NavLink to="/my-programs"><Ticket size={19}/> My programs</NavLink><NavLink to="/community"><Users size={19}/> Community</NavLink><NavLink to="/saved"><Heart size={19}/> Favorites</NavLink><NavLink to="/create"><Plus size={19}/> Create a trip</NavLink>{isOrganization && <><p className="section-title account-title">ORGANIZATION</p><NavLink to="/organization"><BarChart3 size={19}/> Program studio</NavLink></>}<p className="section-title account-title">ACCOUNT</p><NavLink to="/notifications"><Bell size={19}/> Notifications</NavLink><NavLink to="/profile"><UserRound size={19}/> My profile</NavLink><SidebarTokenButton /><div className="side-tip"><Sparkles size={20}/><strong>Travel better together</strong><small>Invite your people, vote on ideas and keep the plan moving.</small></div><LegalLinks /><div className="profile"><SideAvatar user={user}/><div><strong>{user.firstName} {user.lastName}</strong><small>{isOrganization ? user.organizationName || 'Organization' : 'Traveller'}</small></div><button onClick={signOut} aria-label="Sign out"><LogOut size={18}/></button></div></aside><main className="page"><TopBar user={user}/><LegalBanner /><Routes><Route index element={<Discover user={user} embedded />} /><Route path="/trips" element={<MyTrips />} /><Route path="/booking" element={<BookingPage />} /><Route path="/discover" element={<Discover user={user} embedded />} /><Route path="/programs" element={<ProgramsPage />} /><Route path="/my-programs" element={<MyProgramsPage />} /><Route path="/organization" element={isOrganization ? <OrganizationDashboard /> : <Navigate to="/trips" replace />} /><Route path="/community" element={<Community />} /><Route path="/saved" element={<FavoritesPage />} /><Route path="/favorites" element={<Navigate to="/saved" replace />} /><Route path="/create" element={<CreateTrip />} /><Route path="/trips/:id" element={<TripDetail />} /><Route path="/trips/:id/bookings" element={<TripBookingsPage />} /><Route path="/experiences/:id" element={<Experience user={user} embedded fallback={examplesById} />} /><Route path="/trips/:id/route" element={<TripRoute />} /><Route path="/trips/:id/expense" element={<ReceiptExpense />} /><Route path="/trips/:id/ready" element={<DepartureChecklist />} /><Route path="/tokens" element={<TokensPage />} /><Route path="/notifications" element={<Notifications />} /><Route path="/profile" element={<Profile user={user} setUser={updateUser} />} /><Route path="*" element={<Navigate to="/trips" replace />} /></Routes></main></div>;
}

function DiscoverLegacy({ user, embedded = false }: { user: User | null; embedded?: boolean }) { const [trips, setTrips] = useState<Trip[]>(publicExamples); const [q, setQ] = useState(''); const [city, setCity] = useState<{ placeId: string; name: string } | null>(null); const [duration, setDuration] = useState('all'); const [budget, setBudget] = useState('all'); const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [sort, setSort] = useState<'newest' | 'start_date'>('newest'); const [loading, setLoading] = useState(false); const [error, setError] = useState(''); const [live, setLive] = useState(false); const { results: cities, loading: citiesLoading, done: citiesDone } = useCitySuggestions(q, !city); const hasSearch = !!(q.trim() || city || from || to); useEffect(() => { const timer = window.setTimeout(() => { setLoading(true); setError(''); api.publicTrips({ q: city ? undefined : q.trim() || undefined, cityPlaceId: city?.placeId, from: from || undefined, to: to || undefined, sort }).then((x) => { const items = getItems(x); const real = !!items.length || hasSearch; setTrips(real ? items : publicExamples); setLive(real); }).catch(() => { setError('We could not refresh shared trips. Showing a few ideas instead.'); setTrips(hasSearch ? [] : publicExamples); setLive(false); }).finally(() => setLoading(false)); }, 250); return () => window.clearTimeout(timer); }, [q, city, from, to, sort, hasSearch]); const pickCity = (placeId: string, name: string) => { setCity({ placeId, name }); setQ(name); citiesDone(); }; const visibleTrips = trips.filter((trip) => { const days = trip.durationDays || 0; const amount = trip.budgetPerPerson || 0; return (duration === 'all' || (duration === 'short' && days <= 3) || (duration === 'medium' && days >= 4 && days <= 6) || (duration === 'long' && days >= 7)) && (budget === 'all' || (budget === 'low' && amount < 400) || (budget === 'mid' && amount >= 400 && amount <= 700) || (budget === 'high' && amount > 700)); }); const resetFilters = () => { setQ(''); setCity(null); setDuration('all'); setBudget('all'); setFrom(''); setTo(''); setSort('newest'); }; const content = <><section className={embedded ? 'discover-intro' : 'hero'}><p className="eyebrow">SHARED PLANS, PERSONAL STORIES</p><h1>{embedded ? <>Discover your next <i>good story.</i></> : <>Find a trip worth<br/><i>making your own.</i></>}</h1><p>Discover thoughtful itineraries from fellow travellers, then adapt every detail to your own rhythm.</p></section><section className={embedded ? 'discover-workspace' : 'featured'}><div className="discover-search"><div className="search"><Search size={19}/><input value={q} onChange={(e) => { setCity(null); setQ(e.target.value); }} placeholder="Search a city or a trip" autoComplete="off"/><button type="button" onClick={() => cities[0] && pickCity(cities[0].placeId, cities[0].name)}>{citiesLoading ? 'Searching…' : 'Explore'} <ChevronRight size={17}/></button></div>{cities.length > 0 && <div className="hotel-results">{cities.map((c) => <button type="button" key={c.placeId} onClick={() => pickCity(c.placeId, c.name)}><MapPin size={15}/><span><strong>{c.name}</strong><small>{c.description}</small></span></button>)}</div>}</div>{embedded && <div className="discover-filters"><div className="filter-label"><SlidersHorizontal size={16}/> Filters</div><label>Duration<select value={duration} onChange={(e) => setDuration(e.target.value)}><option value="all">Any length</option><option value="short">1–3 days</option><option value="medium">4–6 days</option><option value="long">7+ days</option></select></label><label>Budget<select value={budget} onChange={(e) => setBudget(e.target.value)}><option value="all">Any budget</option><option value="low">Under €400</option><option value="mid">€400–700</option><option value="high">Over €700</option></select></label><label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>To<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label><label>Sort<select value={sort} onChange={(e) => setSort(e.target.value as 'newest' | 'start_date')}><option value="newest">Newest</option><option value="start_date">Start date</option></select></label><button type="button" className="clear-filters" onClick={resetFilters}>Clear</button></div>}<div className="section-head"><div><p className="eyebrow">CURATED BY TRAVELLERS</p><h2>{embedded ? 'Trips to make your own.' : 'Ideas with a point of view.'}</h2></div><span>{loading ? 'Refreshing…' : city ? `${visibleTrips.length} in ${city.name}` : `${visibleTrips.length} experiences`}</span></div>{error && <p className="filter-error">{error}</p>}{visibleTrips.length ? <div className="trip-grid">{visibleTrips.map((t) => <ExperienceCard trip={t} key={t.id} favorite={live && !!user} />)}</div> : <div className="discover-empty"><Compass size={23}/><b>No trips match these filters.</b><p>Try widening your dates, budget, or trip length.</p><button type="button" className="clear-filters" onClick={resetFilters}>Reset filters</button></div>}</section></>; return <main className={embedded ? 'discover discover-embedded' : 'discover'}>{!embedded && <header><Link className="brand dark" to={user ? '/trips' : '/discover'}><span>G</span> GoCity</Link><nav>{user ? <Link to="/trips">My trips</Link> : <><Link to="/login">Sign in</Link><Link className="mini-primary" to="/register">Get started</Link></>}</nav></header>}{content}</main> }
type DiscoverFeed = 'for-you' | 'city-breaks' | 'agencies';

function Discover({ user, embedded = false }: { user: User | null; embedded?: boolean }) {
  const [feed, setFeed] = useState<DiscoverFeed>('for-you');
  const [query, setQuery] = useState('');
  const [trips, setTrips] = useState<Trip[]>([]);
  const [programs, setPrograms] = useState<OrganizationProgram[]>([]);
  const [city, setCity] = useState<{ placeId: string; name: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const citySearch = useCitySuggestions(query, feed === 'city-breaks' && !city);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError('');
      const term = query.trim() || undefined;
      if (feed === 'agencies') {
        Promise.all([api.publishedPrograms(), api.myTrips()])
          .then(([allPrograms, myTrips]) => {
            const cities = new Set(getItems(myTrips).map((trip) => trip.city?.trim().toLowerCase()).filter(Boolean));
            const inMyCities = allPrograms.filter((program) => {
              const location = (program.destination || program.city || '').trim().toLowerCase();
              return location && cities.has(location);
            });
            setPrograms(inMyCities.length ? inMyCities : allPrograms);
            setTrips([]);
          })
          .catch(() => { setPrograms([]); setError('Could not refresh local programs right now.'); })
          .finally(() => setLoading(false));
        return;
      }
      const request = feed === 'for-you'
        ? api.forYouTrips({ q: term })
        : feed === 'city-breaks'
          ? api.cityBreakTrips({ city: city ? undefined : term, cityPlaceId: city?.placeId })
          : api.publicTrips({ q: term });
      request
        .then((response) => {
          const items = getItems(response);
          setTrips(items); setPrograms([]);
        })
        .catch(() => {
          setError('Could not refresh trips right now.');
          setTrips([]);
        })
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [feed, query, city]);

  const switchFeed = (nextFeed: DiscoverFeed) => {
    if (nextFeed === feed) return;
    setQuery('');
    setCity(null);
    setError('');
    setFeed(nextFeed);
  };

  const title = feed === 'for-you' ? 'For you' : feed === 'city-breaks' ? 'City breaks' : 'Agencies';
  return <main className={`discover-phone ${embedded ? 'discover-phone-embedded' : ''}`}>
    <header className="discover-phone-header">
      <Link className="discover-phone-brand" to={user ? '/trips' : '/discover'}><b>Go</b><span>City</span></Link>
      {user ? <Link className="discover-phone-avatar" to="/profile">{(user.avatar?.url || user.sharedPhotoUrl) ? <img src={assetUrl(user.avatar?.url || user.sharedPhotoUrl)} alt="Profile" /> : <>{user.firstName?.[0]}{user.lastName?.[0]}</>}</Link> : <Link className="discover-phone-signin" to="/login">Sign in</Link>}
    </header>
    <section className="discover-phone-intro">
      <h1>Find your next<br />adventure</h1>
      <label className="discover-phone-search"><Search size={14}/><input value={query} onChange={(event) => { setCity(null); setQuery(event.target.value); }} placeholder={feed === 'city-breaks' ? 'Choose a city' : 'Search destinations or trips'} aria-label="Search destinations or trips" /></label>
      {feed === 'city-breaks' && citySearch.results.length > 0 && <div className="hotel-results">{citySearch.results.map((item) => <button type="button" key={item.placeId} onClick={() => { setCity({ placeId: item.placeId, name: item.name }); setQuery(item.name); citySearch.done(); }}><MapPin size={15}/><span><strong>{item.name}</strong><small>{item.description}</small></span></button>)}</div>}
    </section>
    <nav className="discover-phone-tabs" aria-label="Discover trips">
      {([['for-you', 'For you'], ['city-breaks', 'City breaks'], ['agencies', 'Agencies']] as const).map(([value, label]) => <button type="button" key={value} className={feed === value ? 'active' : ''} onClick={() => switchFeed(value)}>{label}</button>)}
    </nav>
    <section className="discover-phone-results" aria-live="polite">
      {loading && (trips.length ? <InlineLoader label={`Finding ${title.toLowerCase()} trips…`}/> : <CardSkeletons count={4} label={`Finding ${title.toLowerCase()} trips`}/>)}
      {error && <p className="discover-phone-status error">{error}</p>}
      {!loading && !error && feed !== 'agencies' && !trips.length && <p className="discover-phone-status">No {title.toLowerCase()} trips found.</p>}
      {!loading && !error && feed === 'agencies' && !programs.length && <p className="discover-phone-status">No local programs or activities found yet.</p>}
      {trips.map((trip) => <DiscoverPhoneCard key={trip.id} trip={trip} />)}
      {feed === 'agencies' && programs.length > 0 && <div className="public-program-grid">{programs.map((program) => <ProgramCard key={program.id} program={program} />)}</div>}
    </section>
  </main>;
}

function DiscoverPhoneCard({ trip }: { trip: Trip }) {
  const cover = useTripCardImage(trip);
  const author = trip.owner ? `${trip.owner.firstName} ${trip.owner.lastName}` : 'GoCity traveller';
  return <article className="discover-phone-card">
    <Link to={`/experiences/${trip.id}`} className="discover-phone-image" style={{ backgroundImage: `linear-gradient(180deg, transparent 44%, rgba(4, 28, 52, .72))${cover ? `, url("${cover}")` : ''}` }}>
      <span>{trip.durationDays || 1} day{trip.durationDays === 1 ? '' : 's'} · by {author}</span>
      <h2>{trip.name}</h2>
    </Link>
    <Link className="discover-phone-itinerary" to={`/experiences/${trip.id}`}><BookOpen size={14}/> View itinerary <ChevronRight size={14}/></Link>
  </article>;
}

function ExperienceCard({ trip, mine = false, favorite = false }: { trip: Trip; mine?: boolean; favorite?: boolean }) { const image = useTripCardImage(trip); const owner = trip.owner; const ownerName = owner ? `${owner.firstName} ${owner.lastName}` : 'GoCity traveller'; const card = <Link className="experience-card" to={mine ? `/trips/${trip.id}` : `/experiences/${trip.id}`}><div className="card-image" style={{ backgroundImage: `linear-gradient(180deg, transparent 30%, rgba(15,25,35,.65))${image ? `, url("${image}")` : ''}` }}><span>{trip.durationDays} days</span><div><p>{mine ? `${roleOf(trip) || 'member'} access` : trip.city || trip.hotelName || 'City guide'}</p><h3>{trip.name}</h3></div></div><div className="card-meta"><span><MapPin size={15}/> {trip.startDate}</span><b>{money(trip.budgetPerPerson)} <small>/ person</small></b></div>{!mine && <div className="trip-owner"><span className="trip-owner-avatar">{owner?.avatarUrl ? <img src={assetUrl(owner.avatarUrl)} alt="" /> : <>{owner?.firstName?.[0] || 'G'}{owner?.lastName?.[0] || ''}</>}</span><small>Created by <b>{ownerName}</b></small></div>}</Link>; return favorite ? <div className="card-with-fav">{card}<FavoriteButton type="trip" targetId={trip.id} title={trip.name} initial={!!trip.isFavorite} /></div> : card }

function MyTrips() { const [trips, setTrips] = useState<Trip[]>([]); const [loading, setLoading] = useState(true); useEffect(() => { api.myTrips().then((x) => setTrips(getItems(x))).catch(() => setTrips([])).finally(() => setLoading(false)); }, []); return <><div className="topline"><div><p className="eyebrow">YOUR ESCAPES</p><h1>My trips</h1></div><Link className="primary compact" to="/create"><Plus size={18}/> Plan a trip</Link></div><InvitationInbox />{loading ? <CardSkeletons count={6} label="Loading your plans"/> : trips.length ? <div className="my-trip-grid">{trips.map((t) => <ExperienceCard trip={t} mine key={t.id}/>)}</div> : <section className="empty"><div className="empty-icon"><Compass/></div><h2>Where will you go next?</h2><p>Build a plan from scratch, or borrow a little inspiration from the community.</p><div><Link className="primary compact" to="/create">Create a trip</Link><Link className="text-link" to="/discover">Discover experiences <ChevronRight size={16}/></Link></div></section>}</> }
function Community() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.publicTrips({ sort: 'newest' })
      .then((response) => setTrips(getItems(response)))
      .catch(() => setError('Could not load community trips right now.'))
      .finally(() => setLoading(false));
  }, []);

  const sharedWhen = (value?: string) => {
    if (!value) return 'recently';
    const hours = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 3_600_000));
    return hours < 1 ? 'just now' : hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
  };

  return <section className="community-page"><div className="topline"><div><p className="eyebrow">TRAVEL TOGETHER</p><h1>Community</h1><p className="muted">Fresh public trips and local ideas from fellow travellers.</p></div><Link className="primary compact" to="/discover"><Compass size={17}/> Explore trips</Link></div>
    {loading ? <CardSkeletons count={3} label="Loading community trips" /> : error ? <p className="error">{error}</p> : !trips.length ? <section className="empty"><div className="empty-icon"><Users/></div><h2>No community trips yet.</h2><p>Publish a trip to share it with fellow travellers.</p><Link className="primary compact" to="/trips">Go to my trips</Link></section> : <div className="community-grid">{trips.map((trip) => <CommunityTripCard key={trip.id} trip={trip} sharedWhen={sharedWhen} />)}</div>}
  </section>;
}

function CommunityTripCard({ trip, sharedWhen }: { trip: Trip; sharedWhen: (value?: string) => string }) {
  const ownerName = trip.owner ? `${trip.owner.firstName} ${trip.owner.lastName}` : 'GoCity traveller';
  const initials = trip.owner ? `${trip.owner.firstName?.[0] || ''}${trip.owner.lastName?.[0] || ''}` : 'G';
  const cover = useTripCardImage(trip);
  return <article className="community-post"><div className="community-author"><span>{initials}</span><div><strong>{ownerName}</strong><small>shared a trip · {sharedWhen(trip.createdAt)}</small></div></div><Link to={`/experiences/${trip.id}`}><div className="community-image" style={{ backgroundImage: `linear-gradient(180deg,transparent,rgba(11,41,65,.62))${cover ? `,url("${cover}")` : ''}` }}><b>{trip.name}</b><small>{trip.durationDays || 1} days · {trip.city || 'City guide'}</small></div></Link><p>{trip.storyExcerpt || trip.story || 'A public trip ready for your own ideas and itinerary.'}</p><div className="community-footer"><span><Users size={15}/> {trip.travelersCount || 1} traveller{trip.travelersCount === 1 ? '' : 's'}</span><Link to={`/experiences/${trip.id}`}>View trip <ChevronRight size={15}/></Link></div></article>;
}

function CreateTrip() {
  const nav = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cityPlaceId, setCityPlaceId] = useState('');
  const [city, setCity] = useState('');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travelersCount, setTravelersCount] = useState(2);
  const [budget, setBudget] = useState('');
  const [interests, setInterests] = useState<string[]>(['Local food', 'Culture']);
  const [pace, setPace] = useState('balanced');
  const [transport, setTransport] = useState('walk');
  const toggleInterest = (interest: string) => setInterests((current) => current.includes(interest) ? current.filter((item) => item !== interest) : [...current, interest]);
  const continueToPreferences = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    if (!name.trim() || !cityPlaceId || !startDate || !endDate) return setError('Add a name, choose a city from the list, and select your dates.');
    if (endDate < startDate) return setError('Your end date must be on or after your start date.');
    setStep(2);
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    if (!name.trim() || !cityPlaceId || !startDate || !endDate) return setError('Add a name, choose a city from the list, and select your dates.');
    if (endDate < startDate) return setError('Your end date must be on or after your start date.');
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const trip = await api.createTrip({ name: name.trim(), startDate, endDate, travelersCount, budgetPerPerson: Number(budget) || undefined, hotelName: form.get('hotelName') || undefined, hotelLatitude: form.get('hotelLatitude') ? Number(form.get('hotelLatitude')) : undefined, hotelLongitude: form.get('hotelLongitude') ? Number(form.get('hotelLongitude')) : undefined, cityPlaceId, city });
      try {
        await api.buildProgramme(trip.id, { interests, pace, transport });
        walletChanged();
      } catch (programmeError: any) {
        // The trip exists already; open it and explain why there is no AI programme (e.g. not enough tokens).
        showToast(programmeError.response?.data?.response_error || 'We could not build the AI programme. You can add activities yourself.', 'error');
      }
      nav(`/trips/${trip.id}`);
    } catch (err: any) { setError(err.response?.data?.response_error || 'We could not create that trip.'); } finally { setBusy(false); }
  };
  const option = (label: string, value: string, current: string, setter: (value: string) => void, icon: string) => <button type="button" className={current === value ? 'selected' : ''} onClick={() => setter(value)}><span>{icon}</span>{label}</button>;
  return <section className="create-flow">
    <header className="create-flow-header"><button type="button" onClick={() => step === 2 ? setStep(1) : nav(-1)} aria-label="Go back">‹</button><Link className="create-flow-brand" to="/trips"><b>Go</b>City</Link><small>Step {step} of 2</small></header>
    <form onSubmit={step === 1 ? continueToPreferences : submit}>
      {step === 1 ? <div className="create-flow-panel"><h1>Where are we going?</h1><CityPicker label="" required onSelect={(selected) => { setCityPlaceId(selected?.placeId || ''); setCity(selected?.name || ''); }} />{city && <div className="create-destination"><div style={{ backgroundImage: "url('https://images.unsplash.com/photo-1555881400-74d7acaacd8b?auto=format&fit=crop&w=500&q=80')" }}/><span><b>{city}</b><small>Selected destination</small></span><Check size={14}/></div>}<label>Trip name<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Our Lisbon trip" autoFocus required /></label><div className="create-flow-two"><label>Start date<input value={startDate} onChange={(event) => setStartDate(event.target.value)} type="date" required /></label><label>End date<input value={endDate} onChange={(event) => setEndDate(event.target.value)} min={startDate || undefined} type="date" required /></label></div><label>Who is traveling?<div className="traveler-count"><button type="button" onClick={() => setTravelersCount(Math.max(1, travelersCount - 1))}>−</button><b>{travelersCount} {travelersCount === 1 ? 'traveler' : 'travelers'}</b><button type="button" onClick={() => setTravelersCount(travelersCount + 1)}>+</button></div></label><div className="create-flow-hotel"><b>Hotel or address <small>(optional)</small></b><HotelPicker cityPlaceId={cityPlaceId} /></div></div> : <div className="create-flow-panel preferences"><p className="eyebrow">TRAVEL PREFERENCES</p><h1>Make room for what you love</h1><div className="create-trip-summary"><MapPin size={18}/><span><b>{city || 'Your destination'}</b><small>{startDate || 'Start date'} – {endDate || 'End date'} · {travelersCount} travelers</small></span></div><fieldset><legend>Interests <small>Choose a few to personalise your programme.</small></legend><div className="preference-grid">{[['🍴', 'Local food'], ['🏛️', 'Culture'], ['🍃', 'Nature'], ['🛍️', 'Shopping'], ['🏖️', 'Beaches'], ['🌙', 'Nightlife']].map(([icon, label]) => <button type="button" className={interests.includes(label) ? 'selected' : ''} onClick={() => toggleInterest(label)} key={label}><span>{icon}</span>{label}</button>)}</div></fieldset><fieldset><legend>Travel pace <small>How full do you want your days to be?</small></legend><div className="preference-grid three">{option('Relaxed', 'relaxed', pace, setPace, '♧')}{option('Balanced', 'balanced', pace, setPace, '⚖')}{option('Packed', 'packed', pace, setPace, '⚡')}</div></fieldset><fieldset><legend>Preferred transport <small>How do you like to get around?</small></legend><div className="preference-grid three">{option('Walk', 'walk', transport, setTransport, '♧')}{option('Transit', 'transit', transport, setTransport, '▣')}{option('Drive', 'drive', transport, setTransport, '▱')}</div></fieldset><label>Planned budget per person<div className="create-budget"><span>€</span><input value={budget} onChange={(event) => setBudget(event.target.value)} inputMode="decimal" type="number" min="0" placeholder="320" /></div></label></div>}
      {step === 2 && <ProgrammeCostNote />}
      {error && <p className="create-flow-error">{error}</p>}
      <footer className="create-flow-footer"><button className="create-flow-next" disabled={busy}>{busy ? 'Creating your trip…' : step === 1 ? 'Continue' : 'Build my programme'} <ChevronRight size={17}/></button>{step === 2 && <button type="button" className="create-flow-skip" disabled={busy} onClick={async () => { const form = document.querySelector('.create-flow form') as HTMLFormElement | null; if (!form) return; const data = new FormData(form); setBusy(true); setError(''); try { const trip = await api.createTrip({ name: name.trim(), startDate, endDate, travelersCount, budgetPerPerson: Number(budget) || undefined, hotelName: data.get('hotelName') || undefined, hotelLatitude: data.get('hotelLatitude') ? Number(data.get('hotelLatitude')) : undefined, hotelLongitude: data.get('hotelLongitude') ? Number(data.get('hotelLongitude')) : undefined, cityPlaceId, city }); nav(`/trips/${trip.id}`); } catch (err: any) { setError(err.response?.data?.response_error || 'We could not create that trip.'); } finally { setBusy(false); } }}>Skip preferences</button>}</footer>
    </form>
  </section>;
}

function TripDetail() { const { id = '' } = useParams(); const [trip, setTrip] = useState<Trip | null>(null); const [activities, setActivities] = useState<Activity[]>([]); const [showForm, setShowForm] = useState(false); const [error, setError] = useState(''); const [version, setVersion] = useState(0); const [tab, setTab] = useState<WorkspaceTab>(() => (new URLSearchParams(window.location.search).get('tab') as WorkspaceTab | null) || 'itinerary'); const reloadTrip = () => api.trip(id).then((t) => { setTrip(t); setVersion((v) => v + 1); }).catch(() => {}); useEffect(() => { api.trip(id).then(setTrip).catch(() => setError('This trip could not be found or you no longer have access to it.')); api.activities(id).then((x) => setActivities(getItems(x))).catch(() => {}); }, [id]); const addActivity = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); try { const activity = await api.addActivity(id, { name: f.get('name'), dayNumber: Number(f.get('dayNumber')), startTime: f.get('startTime'), endTime: f.get('endTime'), ...placeFields(f), transportation: f.get('transportation'), expense: Number(f.get('expense')) || 0 }); setActivities([...activities, activity]); setShowForm(false); } catch (err: any) { setError(err.response?.data?.response_error || 'Activity could not be added.'); } }; const replaceActivity = (updated: Activity) => setActivities((current) => current.map((activity) => activity.id === updated.id ? updated : activity)); const removeActivity = (removedId: number) => setActivities((current) => current.filter((activity) => activity.id !== removedId)); if (error && !trip) return <p className="error">{error}</p>; if (!trip) return <PageLoader label="Loading your trip…"/>; const byDay = Array.from({ length: trip.durationDays || 1 }, (_, i) => ({ day: i + 1, rows: activities.filter((a) => a.dayNumber === i + 1) })); return <><div className="trip-hero"><div><p className="eyebrow">{(roleOf(trip) || 'owner').toUpperCase()} · {(trip.visibility || 'private').toUpperCase()} TRIP{trip.city ? ` · ${trip.city.toUpperCase()}` : ''}</p><h1>{trip.name}</h1><p><CalendarDays size={16}/> {trip.startDate} — {trip.endDate} <span>·</span> <Users size={16}/> {trip.travelersCount} travellers</p></div>{canEdit(trip) && <button className="primary compact" onClick={() => { if (tab !== 'itinerary') { setTab('itinerary'); setShowForm(true); } else setShowForm(!showForm); }}><Plus size={17}/> Add to plan</button>}</div><TripWorkspace trip={trip} activities={activities} refreshKey={version} tab={tab} onTabChange={setTab} onActivityAccepted={(activity) => setActivities((current) => current.some((item) => item.id === activity.id) ? current : [...current, activity].sort((a, b) => a.dayNumber - b.dayNumber || a.startTime.localeCompare(b.startTime)))} overview={<><div className="stats"><Stat icon={<Wallet/>} label="Plan budget" value={money(trip.totalBudget || (trip.budgetPerPerson || 0) * trip.travelersCount)} /><Stat icon={<Hotel/>} label="Starting point" value={trip.hotelName || 'Add a hotel'} /><Stat icon={<Wallet/>} label="Spent so far" value={`${money(trip.totalExpenses)} · ${money(trip.totalExpensesPerPerson)} pp`} /></div><div className="trip-tools"><Link to={`/trips/${id}/bookings`}><Plane size={16}/><span><b>Bookings</b><small>Flights and eSIM plans</small></span><ChevronRight size={16}/></Link><Link to={`/trips/${id}/route`}><MapPin size={16}/><span><b>Activity map</b><small>See each day’s stops</small></span><ChevronRight size={16}/></Link><Link to={`/trips/${id}/expense`}><Wallet size={16}/><span><b>Add expense</b><small>Keep the budget current</small></span><ChevronRight size={16}/></Link><Link to={`/trips/${id}/ready`}><Check size={16}/><span><b>Departure list</b><small>Travel prepared</small></span><ChevronRight size={16}/></Link></div><TripHotelEditor trip={trip} onChanged={reloadTrip} /></>} itinerary={<>{showForm && <form className="quick-form" onSubmit={addActivity}><input name="name" required placeholder="Activity name"/><input name="dayNumber" type="number" min="1" max={trip.durationDays} defaultValue="1"/><input name="startTime" type="time" required defaultValue="10:00"/><input name="endTime" type="time" required defaultValue="11:00"/><PlacePicker required near={trip.cityPlaceId} placeholder="Place: search and pick it"/><select name="transportation"><option value="walk">Walk</option><option value="public_transport">Public transport</option><option value="drive">Drive</option></select><input name="expense" type="number" min="0" step="0.01" placeholder="Cost €"/><button className="primary compact">Add</button></form>}<section className="itinerary"><div className="section-head"><div><p className="eyebrow">YOUR ITINERARY</p><h2>Keep the day flowing.</h2></div><Link className="text-link" to={`/trips/${id}/route`}><MapPin size={15}/> View activity map</Link></div>{byDay.map(({ day, rows }, index) => <ItineraryDay key={day} day={day} defaultOpen={index === 0} summary={rows.length ? `${rows.length} stops` : 'Room to wander'}>{rows.length ? rows.map((a) => <ActivityRow activity={a} date={dayDate(trip.startDate, day)} tripId={id} trip={trip} editable={canEdit(trip)} onChanged={replaceActivity} onDeleted={removeActivity} key={a.id}/>) : canEdit(trip) ? <button className="add-empty" onClick={() => setShowForm(true)}><Plus size={16}/> Add an activity</button> : <span className="muted">Free time</span>}</ItineraryDay>)}</section></>}/></> }
function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) { return <div className="stat"><span>{icon}</span><div><small>{label}</small><strong>{value}</strong></div></div> }
const dayDate = (start: string, day: number) => new Date(Date.parse(`${start}T00:00:00Z`) + (day - 1) * 86400000).toISOString().slice(0, 10);
function ActivityRow({ activity, date, tripId, trip, editable, onChanged, onDeleted }: { activity: Activity; date?: string; tripId: string; trip: Trip; editable: boolean; onChanged: (activity: Activity) => void; onDeleted: (activityId: number) => void }) { const [editing, setEditing] = useState(false); const [deleting, setDeleting] = useState(false); const remove = async () => { if (!window.confirm(`Delete “${activity.name}” from this trip?`)) return; setDeleting(true); try { await api.deleteActivity(tripId, activity.id); onDeleted(activity.id); showToast('Activity deleted.', 'success'); } catch (cause: any) { setDeleting(false); showToast(cause?.response?.data?.response_error || 'This activity could not be deleted. Please try again.', 'error'); } }; const Icon = activity.transportation === 'drive' ? Car : activity.transportation === 'public_transport' ? TrainFront : Footprints; const located = activity.placeLatitude != null || activity.meetingLatitude != null; if (editing) return <article className="activity activity-edit"><time>{activity.startTime.slice(0,5)}</time><div className="timeline-dot"></div><TripActivityEditor trip={trip} activity={activity} onCancel={() => setEditing(false)} onSaved={(updated) => { onChanged(updated); setEditing(false); }}/></article>; return <article className="activity"><time>{activity.startTime.slice(0,5)}</time><div className="timeline-dot"></div><div className="activity-content"><ActivityPhoto activity={activity} nearPlaceId={trip.cityPlaceId}/><div className="activity-info"><h3>{activity.name}</h3>{activity.programId ? <Link className="local-activity-tag" to={`/programs/${activity.programId}`}>Local activity · {formatDuration(Math.max(15, (Number(activity.endTime.slice(0, 2)) * 60 + Number(activity.endTime.slice(3, 5))) - (Number(activity.startTime.slice(0, 2)) * 60 + Number(activity.startTime.slice(3, 5)))))}</Link> : null}<p><MapPin size={14}/> {activity.placeName || 'Location to decide'}{!located && <span className="no-location-tag">not on the map</span>}</p>{activity.placeId && <PlaceDetailsToggle placeId={activity.placeId} date={date}/>}</div><div className="activity-actions"><span><Icon size={15}/> {activity.transportation === 'public_transport' ? 'Transit' : activity.transportation === 'drive' ? 'Drive' : 'Walk'}</span>{located && <Link to={`/trips/${tripId}/route?day=${activity.dayNumber}&activity=${activity.id}`}>Map</Link>}{editable && <button type="button" onClick={() => setEditing(true)}><Pencil size={13}/> Edit</button>}{editable && <button type="button" className="activity-delete" onClick={remove} disabled={deleting} aria-label={`Delete ${activity.name}`}><Trash2 size={13}/> {deleting ? 'Deleting…' : 'Delete'}</button>}{activity.expense > 0 && <b>{money(activity.expense)}</b>}</div></div></article> }

export default App;
