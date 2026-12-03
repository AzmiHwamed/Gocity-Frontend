import axios from 'axios';
import type { Activity, AdminEsimPlan, AdminOverview, AppLink, Paged, AppNotification, AuthResult, CitySuggestion, DayRoute, Envelope, EsimList, Expense, ExpenseSummary, Favorite, FlightPlace, FlightCalendar, Inspiration, BudgetFlights, FlightPrices, TripBooking, TripFlights, PlaceDetails, FavoritePage, FavoriteType, GalleryItem, HotelPage, LegalDocument, LegalKind, LegalStatus, LegalVersion, PlaceResult, Interest, CurrencyOption, LanguageOption, OrganizationAnalytics, OrganizationProgram, ProgramBooking, ProgramBookingsOverview, ProgramChatMessage, ProgramCheckout, ProgramPaymentRecord, ProgramDocument, ProgramDocumentVisibility, ProgramParticipant, Trip, TripMessage, TokenPackage, TokenPurchase, SharedTrip, User, WalletSummary } from './types';
import { showToast } from './ToastHost';
import { learnNames } from './i18n/protected';
import { forgetTravelerCoreLink, publishTravelerCoreSession, signOutOfTravelerCore } from './travelerCoreSso';

// .env.example names it VITE_API_BASE_URL; accept both.
const client = axios.create({ baseURL: import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1' });
/** Backend paths need the API origin when the app runs on another port. Profile uploads
 * are always served by GoCity's `/files` endpoint, even if an older response carries a
 * stale development origin. Traveler Core's canonical profile-image route stays unchanged. */
export const assetUrl = (path?: string | null) => {
  if (!path) return '';
  const resolved = new URL(path, client.defaults.baseURL);
  if (resolved.pathname.startsWith('/files/')) return new URL(`${resolved.pathname}${resolved.search}`, client.defaults.baseURL).toString();
  return resolved.toString();
};
const token = () => localStorage.getItem('gocity_access_token');
const messageFromError = (error: unknown, fallback = 'Something went wrong. Please try again.') => {
  const candidate = error as { code?: string; response?: { status?: number; data?: Partial<Envelope<unknown>> & { message?: string | string[] } }; message?: string };
  const message = candidate.response?.data?.response_error ?? candidate.response?.data?.message ?? candidate.message;
  if (!candidate.response && (candidate.code === 'ERR_NETWORK' || candidate.message === 'Network Error')) return 'Unable to reach GoCity. Check your connection and try again.';
  if (candidate.response?.status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (candidate.response?.status && candidate.response.status >= 500) return 'GoCity is temporarily unavailable. Please try again shortly.';
  if (candidate.response?.status === 403) return 'You do not have permission to do that.';
  if (candidate.response?.status === 404) return 'We could not find what you were looking for.';
  return Array.isArray(message) ? message.join('; ') : message || fallback;
};
client.interceptors.request.use((config) => { if (token()) config.headers.Authorization = `Bearer ${token()}`; return config; });
client.interceptors.response.use(
  (response) => { learnNames(response.data); return response; },
  async (error) => {
    const request = error.config;
    if (error.response?.status === 401 && !request._retry && localStorage.getItem('gocity_refresh_token')) {
      request._retry = true;
      try {
        const { data } = await axios.post<Envelope<AuthResult>>(`${client.defaults.baseURL}/auth/refresh`, { refreshToken: localStorage.getItem('gocity_refresh_token') });
        saveSession(data.response_body); request.headers.Authorization = `Bearer ${data.response_body.accessToken}`; return client(request);
      } catch { clearSession(); }
    }
    if (!request?.suppressToast) showToast(messageFromError(error), 'error');
    return Promise.reject(error);
  },
);
export const saveSession = (session: AuthResult) => {
  localStorage.setItem('gocity_access_token', session.accessToken); localStorage.setItem('gocity_refresh_token', session.refreshToken); localStorage.setItem('gocity_user', JSON.stringify(session.user));
  // Single sign-on: keep the shared session in TravelerCore's cookie so SmartTravel signs in too.
  if (session.travelerCoreRefreshToken) void publishTravelerCoreSession(session.travelerCoreRefreshToken);
};
export const clearSession = () => { ['gocity_access_token', 'gocity_refresh_token', 'gocity_user'].forEach((key) => localStorage.removeItem(key)); forgetTravelerCoreLink(); };
/** User-initiated sign-out: revokes this device's GoCity refresh token and ends the shared
 * TravelerCore session (signing out of SmartTravel too). Await it before navigating. */
export const signOutEverywhere = async () => {
  const refreshToken = localStorage.getItem('gocity_refresh_token');
  const coreSignOut = signOutOfTravelerCore();
  clearSession();
  if (refreshToken) await client.post('/auth/logout', { refreshToken }, { suppressToast: true } as any).catch(() => undefined);
  await coreSignOut;
};
/** Accept the API envelope while still tolerating plain JSON from endpoints/proxies. */
const body = <T>(p: Promise<{ data: Envelope<T> | T }>) => p.then((r) => {
  const payload = r.data as Envelope<T>;
  if (payload && typeof payload === 'object' && 'response_body' in payload) return payload.response_body as T;
  return r.data as T;
});
export const apiError = (error: unknown, fallback = 'Something went wrong. Please try again.') => messageFromError(error, fallback);
export const api = {
  login: (email: string, password: string, acceptTerms = false) => body<AuthResult>(client.post('/auth/login', { email, password, acceptTerms })),
  oauthLogin: (provider: 'google' | 'facebook', firebaseIdToken: string, acceptTerms = false, password?: string) => body<AuthResult>(client.post('/auth/oauth/login', { provider, firebaseIdToken, acceptTerms, ...(password ? { password } : {}) })),
  register: (input: Record<string, string | boolean>) => body<{ message: string }>(client.post('/auth/register', input)),
  registerOrganization: (input: Record<string, string | boolean>) => body<{ message: string }>(client.post('/auth/register-organization', input)),
  verifyRegistration: (email: string, otp: string) => body<AuthResult>(client.post('/auth/verify-registration', { email, otp })),
  me: () => body<User>(client.get('/auth/me')),
  /** DELETE /users/me: the current password confirms it. */
  deleteMe: (password: string) => body<{ transferredTrips: { tripId: number; newOwnerId: number }[]; deletedTrips: number[]; deletedPrograms: number[] }>(client.delete('/users/me', { data: { password }, suppressToast: true } as any)),
  updateMe: (input: Record<string, string> | FormData) => body<User>(client.patch('/users/me', input)),
  interests: () => body<Interest[]>(client.get('/interests')),
  currencies: () => body<CurrencyOption[]>(client.get('/currency/currencies')),
  /** Languages the AI translation service supports. */
  translationLanguages: () => body<LanguageOption[]>(client.get('/translation/languages', { suppressToast: true } as any)),
  /** Translates texts to `target` (default: my preferred language); `source` omitted = auto-detect. */
  translateTexts: (texts: string[], target?: string, source?: string) => body<{ target: string; translations: string[] }>(client.post('/translation/texts', { texts, target, source }, { suppressToast: true } as any)),
  createInterest: (name: string) => body<Interest>(client.post('/interests', { name })),
  updateInterest: (id: number, name: string) => body<Interest>(client.patch(`/interests/${id}`, { name })),
  deleteInterest: (id: number) => body<void>(client.delete(`/interests/${id}`)),
  notifications: () => body<AppNotification[]>(client.get('/notifications')),
  markNotificationRead: (id: number) => body<void>(client.patch(`/notifications/${id}/read`)),
  markAllNotificationsRead: () => body<void>(client.patch('/notifications/read-all')),
  registerDevice: (token: string) => body<void>(client.post('/notifications/devices', { token, platform: 'web' })),
  logout: (refreshToken: string) => body<void>(client.post('/auth/logout', { refreshToken })),
  /** Exchanges a TravelerCore access token (from GET {core}/sso/continue) for a GoCity session. */
  continueWithTravelerCore: (accessToken: string, acceptTerms = false, quiet = false) => body<AuthResult>(client.post('/auth/traveler-core/continue', { accessToken, acceptTerms }, { suppressToast: quiet } as any)),
  forgotPassword: (email: string) => body<{ message: string }>(client.post('/auth/forgot-password', { email })),
  verifyOtp: (email: string, otp: string) => body<{ resetToken: string; expiresIn: number }>(client.post('/auth/verify-otp', { email, otp })),
  resetPassword: (resetToken: string, newPassword: string) => body<{ message: string }>(client.post('/auth/reset-password', { resetToken, newPassword })),
  publicTrips: (params: { q?: string; cityPlaceId?: string; from?: string; to?: string; sort?: 'newest' | 'start_date' } = {}) => body<Trip[] | { items: Trip[] }>(client.get('/trips/public', { params })),
  adminOverview: () => body<AdminOverview>(client.get('/users/admin/overview')),
  adminUsers: (params: { page?: number; limit?: number; search?: string; role?: string } = {}) => body<Paged<User>>(client.get('/users', { params })),
  adminTrips: (params: { page?: number; limit?: number; search?: string; visibility?: string } = {}) => body<Paged<Trip>>(client.get('/users/admin/trips', { params })),
  adminCreateUser: (input: Record<string, string>) => body<User>(client.post('/users', input)),
  adminDeleteUser: (id: number) => body<void>(client.delete(`/users/${id}`)),
  adminPrograms: () => body<OrganizationProgram[]>(client.get('/admin/programs')),
  adminSetProgramPublished: (id: number, isPublished: boolean) => body<OrganizationProgram>(client.patch(`/admin/programs/${id}/publish`, { isPublished })),
  adminDeleteProgram: (id: number) => body<void>(client.delete(`/admin/programs/${id}`)),
  adminEsimPlans: (country?: string) => body<AdminEsimPlan[]>(client.get('/booking/esims/plans', { params: country ? { country } : undefined })),
  adminCreateEsimPlan: (input: Record<string, unknown>) => body<AdminEsimPlan>(client.post('/booking/esims/plans', input)),
  adminUpdateEsimPlan: (id: number, input: Record<string, unknown>) => body<AdminEsimPlan>(client.patch(`/booking/esims/plans/${id}`, input)),
  adminDeleteEsimPlan: (id: number) => body<void>(client.delete(`/booking/esims/plans/${id}`)),
  adminUpdateUser: (id: number, input: Partial<Pick<User, 'isActive' | 'role' | 'organizationName'>>) => body<User>(client.patch(`/users/${id}`, input)),
  forYouTrips: (params: { q?: string; cityPlaceId?: string; sort?: 'newest' | 'start_date' } = {}) => body<Trip[] | { items: Trip[] }>(client.get('/trips/public/for-you', { params })),
  cityBreakTrips: (params: { city?: string; cityPlaceId?: string; sort?: 'newest' | 'start_date' } = {}) => body<Trip[] | { items: Trip[] }>(client.get('/trips/public/city-breaks', { params })),
  agencyTrips: (params: { q?: string; cityPlaceId?: string; sort?: 'newest' | 'start_date' } = {}) => body<Trip[] | { items: Trip[] }>(client.get('/trips/public/agencies', { params })),
  // Google Places through the backend
  searchCities: (q: string, sessionToken?: string) => body<CitySuggestion[]>(client.get('/places/cities/search', { params: { q, sessionToken } })),
  tripRoute: (tripId: string, day: number, includeHotel = false) => body<DayRoute>(client.get(`/trips/${tripId}/route`, { params: { day, includeHotel } })),
  tripMessages: (tripId: string, limit = 50) => body<TripMessage[]>(client.get(`/trips/${tripId}/messages`, { params: { limit } })),
  sendTripMessage: (tripId: string, content: string, sharedTripId?: number, sharedActivityId?: number) => body<TripMessage>(client.post(`/trips/${tripId}/messages`, { content: content || undefined, sharedTripId, sharedActivityId })),
  tripChatReadState: (tripId: string) => body<{ unreadCount: number; readAt: string | null }>(client.get(`/trips/${tripId}/messages/read-state`)),
  markTripChatRead: (tripId: string) => body<{ unreadCount: number; readAt: string }>(client.patch(`/trips/${tripId}/messages/read`)),
  // Booking (flights & eSIMs)
  tripFlights: (tripId: string) => body<TripFlights>(client.get(`/booking/trips/${tripId}/flights`)),
  placeDetails: (placeId: string, date?: string) => body<PlaceDetails>(client.get(`/places/details/${encodeURIComponent(placeId)}`, { params: { date } })),
  // Background lookups for card fallback photos: a failure falls back quietly, without a toast.
  quietCitySearch: (q: string) => body<CitySuggestion[]>(client.get('/places/cities/search', { params: { q }, suppressToast: true } as any)),
  quietPlaceDetails: (placeId: string) => body<PlaceDetails>(client.get(`/places/details/${encodeURIComponent(placeId)}`, { suppressToast: true } as any)),
  quietSearchPlaces: (params: { q: string; near?: string; limit?: number }) => body<PlaceResult[]>(client.get('/places/search', { params, suppressToast: true } as any)),
  tripBooking: (tripId: string) => body<TripBooking>(client.get(`/booking/trips/${tripId}`)),
  esims: (country?: string) => body<EsimList>(client.get('/booking/esims', { params: country ? { country } : undefined })),
  flightPlaces: (term: string) => body<FlightPlace[]>(client.get('/booking/flights/places', { params: { term } })),
  appLink: () => body<AppLink>(client.get('/booking/app-link')),
  inspiration: (params: { origin?: string; currency?: string }) => body<Inspiration>(client.get('/booking/inspiration', { params })),
  inspirationBudget: (params: { origin: string; max: number; min?: number; month?: string; currency?: string }) => body<BudgetFlights>(client.get('/booking/inspiration/budget', { params })),
  flightCalendar: (params: { origin: string; destination: string; month: string; tripDays?: number; tripId?: number; adults?: number; currency?: string }) => body<FlightCalendar>(client.get('/booking/flights/calendar', { params })),
  flightPrices: (params: { origin: string; destination: string; departDate: string; returnDate?: string; adults?: number; currency?: string; tripId?: number }) => body<FlightPrices>(client.get('/booking/flights/prices', { params })),
  searchPlaces: (params: { q: string; near?: string; lat?: number; lng?: number; limit?: number }) => body<PlaceResult[]>(client.get('/places/search', { params })),
  hotelSearch: (params: { q?: string; placeId?: string; city?: string; minRating?: number; maxPriceLevel?: number; limit?: number; pageToken?: string }) => body<HotelPage>(client.get('/places/hotels', { params })),
  hotelSuggestions: (tripId: string, params: { minRating?: number; maxPriceLevel?: number; limit?: number; pageToken?: string } = {}) => body<HotelPage>(client.get(`/trips/${tripId}/hotel-suggestions`, { params })),
  setHotel: (tripId: string, input: { placeId: string; pricePerNight?: number; nights?: number; totalPrice?: number; currency?: string; paidById?: number }) => body<Trip>(client.put(`/trips/${tripId}/hotel`, input)),
  removeHotel: (tripId: string) => body<void>(client.delete(`/trips/${tripId}/hotel`)),
  // Privacy policy & terms
  legal: (kind: LegalKind, lang = 'en') => body<LegalDocument>(client.get(`/legal/${kind}`, { params: { lang } })),
  legalVersions: (kind: LegalKind) => body<LegalVersion[]>(client.get(`/legal/${kind}/versions`)),
  legalVersion: (kind: LegalKind, version: string) => body<LegalDocument>(client.get(`/legal/${kind}/versions/${encodeURIComponent(version)}`)),
  legalStatus: () => body<LegalStatus>(client.get('/legal/status')),
  /** Accepts the current versions (both documents by default). */
  acceptLegal: (types?: ('terms_of_use' | 'privacy_policy')[]) => body<LegalStatus>(client.post('/legal/accept', { types })),
  // Favorites
  favorites: (params: { type?: FavoriteType; page?: number; limit?: number } = {}) => body<FavoritePage>(client.get('/favorites', { params })),
  addFavorite: (type: FavoriteType, targetId: string | number, title?: string) => body<Favorite>(client.post('/favorites', { type, targetId: String(targetId), title })),
  removeFavorite: (type: FavoriteType, targetId: string | number) => body<void>(client.delete(`/favorites/${type}/${encodeURIComponent(String(targetId))}`)),
  /** Which of these ids are in my favorites. */
  checkFavorites: (type: FavoriteType, ids: (string | number)[]) => body<string[]>(client.get('/favorites/check', { params: { type, ids: ids.join(',') } })),
  // Expenses
  expenses: (tripId: string) => body<Expense[]>(client.get(`/trips/${tripId}/expenses`)),
  /** Totals converted into `currency` (default: the user's preferred currency). */
  expenseSummary: (tripId: string, currency?: string) => body<ExpenseSummary>(client.get(`/trips/${tripId}/expenses/summary`, { params: currency ? { currency } : {} })),
  addExpense: (tripId: string, input: Record<string, unknown>) => body<Expense>(client.post(`/trips/${tripId}/expenses`, input)),
  updateExpense: (tripId: string, expenseId: number, input: Record<string, unknown>) => body<Expense>(client.patch(`/trips/${tripId}/expenses/${expenseId}`, input)),
  deleteExpense: (tripId: string, expenseId: number) => body<void>(client.delete(`/trips/${tripId}/expenses/${expenseId}`)),
  /** All of my trips: the API pages its results (10 by default), so every page is loaded. */
  myTrips: async (): Promise<Trip[]> => {
    const all: Trip[] = [];
    for (let page = 1; page <= 50; page++) {
      const result = await body<Trip[] | { items: Trip[] }>(client.get('/trips', { params: { page, limit: 100 } }));
      const items = Array.isArray(result) ? result : result.items ?? [];
      all.push(...items);
      if (Array.isArray(result) || items.length < 100) break;
    }
    return all;
  },
  /** SmartTravel trips (shared through TravelerCore) not in GoCity yet. */
  sharedTrips: () => body<SharedTrip[]>(client.get('/shared-trips', { suppressToast: true } as any)),
  importSharedTrip: (id: string) => body<Trip>(client.post(`/shared-trips/${id}/import`, {}, { suppressToast: true } as any)),
  trip: (id: string) => body<Trip>(client.get(`/trips/${id}`)),
  publicTrip: (id: string) => body<Trip>(client.get(`/trips/public/${id}`)),
  createTrip: (input: Record<string, unknown>) => body<Trip>(client.post('/trips', input)),
  walletMe: () => body<WalletSummary>(client.get('/wallet/me', { suppressToast: true } as any)),
  tokenPackages: () => body<{ available: boolean; packages: TokenPackage[] }>(client.get('/wallet/packages', { suppressToast: true } as any)),
  startTokenPurchase: (packageId: string) => body<TokenPurchase & { checkoutUrl: string }>(client.post('/wallet/purchases', { packageId }, { suppressToast: true } as any)),
  verifyTokenPurchase: (id: number) => body<TokenPurchase>(client.post(`/wallet/purchases/${id}/verify`, {}, { suppressToast: true } as any)),
  tokenPurchases: () => body<TokenPurchase[]>(client.get('/wallet/purchases', { suppressToast: true } as any)),
  buildProgramme: (tripId: number | string, input: { interests: string[]; pace: string; transport: string }) => body<unknown>(client.post(`/trips/${tripId}/programme/generate`, input, { suppressToast: true } as any)),
  updateTrip: (id: string, input: Record<string, unknown>) => body<Trip>(client.patch(`/trips/${id}`, input)),
  copyTrip: (sourceTripId: string, targetTripId: number, fixes: { sourceActivityId: number; dayNumber: number; startTime: string; endTime: string }[] = [], targetFixes: { targetActivityId: number; dayNumber: number; startTime: string; endTime: string }[] = []) => body<Activity[]>(client.post(`/trips/${sourceTripId}/copy`, { targetTripId, fixes, targetFixes })),
  previewTripImport: (sourceTripId: string, targetTripId: number, fixes: { sourceActivityId: number; dayNumber: number; startTime: string; endTime: string }[] = [], targetFixes: { targetActivityId: number; dayNumber: number; startTime: string; endTime: string }[] = []) => body<{ conflicts: Activity[] }>(client.post(`/trips/${sourceTripId}/activities/import/preview`, { targetTripId, fixes, targetFixes })),
  importTripActivities: (sourceTripId: string, targetTripId: number, fixes: { sourceActivityId: number; dayNumber: number; startTime: string; endTime: string }[], targetFixes: { targetActivityId: number; dayNumber: number; startTime: string; endTime: string }[] = []) => body<Activity[]>(client.post(`/trips/${sourceTripId}/activities/import`, { targetTripId, fixes, targetFixes })),
  activities: (tripId: string) => body<any>(client.get(`/trips/${tripId}/activities`)),
  addActivity: (tripId: string, input: Record<string, unknown>) => body<any>(client.post(`/trips/${tripId}/activities`, input)),
  updateActivity: (tripId: string, activityId: number, input: Record<string, unknown>) => body<any>(client.patch(`/trips/${tripId}/activities/${activityId}`, input)),
  deleteActivity: (tripId: string, activityId: number) => body<void>(client.delete(`/trips/${tripId}/activities/${activityId}`)),
  ideas: (tripId: string) => body<any>(client.get(`/trips/${tripId}/ideas`)),
  addIdea: (tripId: string, input: Record<string, unknown>) => body<any>(client.post(`/trips/${tripId}/ideas`, input)),
  vote: (tripId: string, ideaId: number, value: string) => body<any>(client.put(`/trips/${tripId}/ideas/${ideaId}/vote`, { value })),
  deleteIdea: (tripId: string, ideaId: number) => body<void>(client.delete(`/trips/${tripId}/ideas/${ideaId}`)),
  members: (tripId: string) => body<any[]>(client.get(`/trips/${tripId}/members`)),
  invite: (tripId: string, input: Record<string, unknown>) => body<any>(client.post(`/trips/${tripId}/invitations`, input)),
  invitations: () => body<any[]>(client.get('/invitations')),
  acceptInvitation: (id: number) => body<any>(client.post(`/invitations/${id}/accept`)),
  declineInvitation: (id: number) => body<void>(client.post(`/invitations/${id}/decline`)),
  searchUsers: (q: string, excludeTripId?: string) => body<any[]>(client.get('/users/search', { params: { q, excludeTripId } })),
  updateVisibility: (tripId: string, visibility: string) => body<any>(client.patch(`/trips/${tripId}/visibility`, { visibility })),
  shareDetails: (tripId: string, input: Record<string, unknown>) => body<any>(client.patch(`/trips/${tripId}/share-details`, input)),
  addTripGallery: (tripId: string, images: File[]) => { const form = new FormData(); images.forEach((image) => form.append('images', image)); return body<any[]>(client.post(`/trips/${tripId}/gallery`, form)); },
  setTripCover: (tripId: string, mediaId: number | null) => body<void>(client.patch(`/trips/${tripId}/cover`, { mediaId })),
  tripGallery: (tripId: string) => body<GalleryItem[]>(client.get(`/trips/${tripId}/gallery`)),
  /** One file per request, so each file gets its own progress bar and its own error. */
  uploadTripMedia: (tripId: string, file: File, onProgress?: (percent: number) => void) => { const form = new FormData(); form.append('images', file); return body<GalleryItem[]>(client.post(`/trips/${tripId}/gallery`, form, { onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded / e.total) * 100)) })).then((items) => items[0]); },
  reorderGallery: (tripId: string, mediaIds: number[]) => body<GalleryItem[]>(client.patch(`/trips/${tripId}/gallery/order`, { mediaIds })),
  deleteGalleryItem: (tripId: string, mediaId: number) => body<void>(client.delete(`/trips/${tripId}/gallery/${mediaId}`)),
  inviteLink: (tripId: string) => body<{ code: string; url: string; role: string }>(client.get(`/trips/${tripId}/invite-link`)),
  regenerateInviteLink: (tripId: string) => body<{ code: string; url: string; role: string }>(client.post(`/trips/${tripId}/invite-link/regenerate`)),
  previewInvite: (code: string) => body<any>(client.get(`/trips/invite/${code}`)),
  joinInvite: (code: string) => body<{ tripId: number; role: string; alreadyMember: boolean }>(client.post(`/trips/invite/${code}/join`)),
  organizationPrograms: () => body<OrganizationProgram[]>(client.get('/organizations/programs')),
  organizationAnalytics: () => body<OrganizationAnalytics>(client.get('/organizations/analytics')),
  createOrganizationProgram: (input: Record<string, unknown>) => body<OrganizationProgram>(client.post('/organizations/programs', input)),
  updateOrganizationProgram: (id: number, input: Record<string, unknown>) => body<OrganizationProgram>(client.patch(`/organizations/programs/${id}`, input)),
  deleteOrganizationProgram: (id: number) => body<void>(client.delete(`/organizations/programs/${id}`)),
  publishedPrograms: () => body<OrganizationProgram[]>(client.get('/programs')),
  program: (id: number | string) => body<OrganizationProgram>(client.get(`/programs/${id}`)),
  joinProgram: (id: number, payment?: 'deposit' | 'full', accommodationIds?: number[]) => body<ProgramBooking>(client.post(`/programs/${id}/join`, { ...(payment ? { payment } : {}), ...(accommodationIds?.length ? { accommodationIds } : {}) })),
  /** Adds a single activity to one of my trips as a stop on the day and start time picked; it lasts the activity duration. */
  addProgramToTrip: (id: number, input: { tripId: number; dayNumber?: number; startTime?: string }) => body<Activity>(client.post(`/programs/${id}/add-to-trip`, input)),
  leaveProgram: (id: number) => body<ProgramBooking>(client.post(`/programs/${id}/leave`)),
  /** Paid programs are joined by paying on Moyasar's hosted checkout; the payment-result page then verifies it. */
  startProgramPayment: (id: number, payment: 'deposit' | 'full' = 'full', accommodationIds?: number[]) => body<ProgramCheckout>(client.post(`/programs/${id}/payments`, { payment, returnTo: 'web', ...(accommodationIds?.length ? { accommodationIds } : {}) })),
  verifyProgramPayment: (id: number, paymentId: number) => body<ProgramPaymentRecord>(client.post(`/programs/${id}/payments/${paymentId}/verify`, {}, { suppressToast: true } as any)),
  myPrograms: (when: 'upcoming' | 'past', page = 1, limit = 12) => body<Paged<OrganizationProgram>>(client.get('/users/me/programs', { params: { when, page, limit } })),
  programDocuments: (id: number) => body<ProgramDocument[]>(client.get(`/programs/${id}/documents`)),
  /** One request per file so each gets its own progress bar. */
  uploadProgramDocument: (id: number, file: File, meta: { visibility: ProgramDocumentVisibility; category?: string }, onProgress?: (percent: number) => void) => { const form = new FormData(); form.append('files', file); form.append('visibility', meta.visibility); if (meta.category) form.append('category', meta.category); return body<ProgramDocument[]>(client.post(`/organizations/programs/${id}/documents`, form, { suppressToast: true, onUploadProgress: (e: { loaded: number; total?: number }) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0) } as any)); },
  updateProgramDocument: (id: number, documentId: number, input: Partial<Pick<ProgramDocument, 'title' | 'description' | 'category' | 'visibility'>>) => body<ProgramDocument>(client.patch(`/organizations/programs/${id}/documents/${documentId}`, input)),
  reorderProgramDocuments: (id: number, ids: number[]) => body<ProgramDocument[]>(client.put(`/organizations/programs/${id}/documents/order`, { ids })),
  deleteProgramDocument: (id: number, documentId: number) => body<void>(client.delete(`/organizations/programs/${id}/documents/${documentId}`)),
  /** The file itself, fetched with the user's token: documents have no public URL. */
  programDocumentFile: (id: number, documentId: number) => client.get<Blob>(`/programs/${id}/documents/${documentId}/file`, { responseType: 'blob' }).then((r) => r.data),
  /** Organizer: everyone who booked, their accommodation, what they paid, and who left after paying. */
  programBookings: (id: number) => body<ProgramBookingsOverview>(client.get(`/organizations/programs/${id}/bookings`)),
  programParticipants: (id: number) => body<ProgramParticipant[]>(client.get(`/organizations/programs/${id}/participants`)),
  programParticipant: (id: number) => body<any>(client.get(`/programs/${id}/participant`)),
  programChat: (id: number, before?: number) => body<{ items: ProgramChatMessage[]; hasMore: boolean }>(client.get(`/programs/${id}/chat`, { params: { before, limit: 30 } })),
  sendProgramChat: (id: number, content: string, image?: File) => { if (!image) return body<ProgramChatMessage>(client.post(`/programs/${id}/chat`, { content })); const form = new FormData(); form.append('content', content); form.append('image', image); return body<ProgramChatMessage>(client.post(`/programs/${id}/chat`, form)); },
  deleteProgramChat: (id: number, messageId: number) => body<void>(client.delete(`/programs/${id}/chat/${messageId}`)),
  programChatUnread: (id: number) => body<{ unreadCount: number }>(client.get(`/programs/${id}/chat/read`, { suppressToast: true } as any)),
  markProgramChatRead: (id: number, messageId?: number) => body<{ unreadCount: number }>(client.post(`/programs/${id}/chat/read`, messageId ? { messageId } : {}, { suppressToast: true } as any)),
  addProgramImages: (id: number, images: File[]) => { const form = new FormData(); images.forEach((image) => form.append('images', image)); return body<GalleryItem[]>(client.post(`/organizations/programs/${id}/images`, form)); },
  removeProgramImage: (id: number, imageId: number) => body<void>(client.delete(`/organizations/programs/${id}/images/${imageId}`)),
  setProgramCover: (id: number, imageId: number) => body<OrganizationProgram>(client.patch(`/organizations/programs/${id}/cover`, { imageId })),
};
