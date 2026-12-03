export type Role = 'owner' | 'editor' | 'viewer';

export interface Interest { id: number; name: string }
export interface User { id: number; homeAirportCode?: string | null; /** Currency prices and payments are shown in (3-letter code). */ preferredCurrency?: string; /** Language the app is shown in (code from GET /translation/languages). */ preferredLanguage?: string; firstName: string; lastName: string; email?: string; avatar?: { url: string }; avatarUrl?: string | null; /** Photo set in SmartTravel (shared profile); shown when there is no GoCity avatar. */ sharedPhotoUrl?: string | null; role?: string; isActive?: boolean; organizationName?: string; organizationLocationName?: string | null; organizationLatitude?: number | null; organizationLongitude?: number | null; aboutMe?: string | null; interests?: Interest[]; tripCount?: number; savedCount?: number; sharedTripCount?: number }
export interface User { organizationDescription?: string | null }
export interface Activity { id: number; name: string; description?: string; kind: 'activity' | 'plan'; dayNumber: number; startTime: string; endTime: string; placeName?: string; placeId?: string | null; placeLatitude?: number | null; placeLongitude?: number | null; transportation?: 'walk' | 'public_transport' | 'drive'; expense: number; meetingPointText?: string; meetingLatitude?: number | null; meetingLongitude?: number | null; /** Set when the stop was added from an organization activity. */ programId?: number | null }
export interface Trip { id: number; name: string; startDate: string; endDate: string; travelersCount: number; budgetPerPerson?: number; totalBudget?: number; totalExpenses?: number; totalExpensesPerPerson?: number; actualSpentPerPerson?: number; hotelName?: string; hotelAddress?: string | null; hotelPlaceId?: string | null; hotelLatitude?: number | null; hotelLongitude?: number | null; city?: string | null; cityLatitude?: number | null; cityLongitude?: number | null; cityPlaceId?: string | null; country?: string | null; durationDays: number; role?: Role; myRole?: Role | null; visibility?: 'private' | 'link' | 'public'; coverUrl?: string; story?: string; storyExcerpt?: string; owner?: User; coverMediaId?: number | null; gallery?: GalleryItem[]; tips?: string[]; activities?: Activity[]; isFavorite?: boolean }
/** A trip photo or video (Media row with type=trip). */
export interface GalleryItem { id: number; url: string; mimeType?: string; originalName?: string; size?: number; ownerId?: number; position?: number | null }
export interface Envelope<T> { status_code: number; response_title: string; response_body: T; response_error: string | null }
/** Shared Traveler token wallet (GET /wallet/me); same balance as SmartTravel. */
export interface WalletSummary { enabled: boolean; linked: boolean; availableTokens: number; prices: { tripPlan?: number } }
/** Token package for sale (same catalog as SmartTravel), priced in the currency GoCity charges. */
export interface TokenPackage { id: string; name: string; description: string | null; tokenCount: number; price: number; currency: string }
/** A token purchase made in GoCity. */
export interface TokenPurchase { id: number; packageId: string; packageName: string; tokenCount: number; amount: number; currency: string; status: 'initiated' | 'paid' | 'failed'; credited: boolean; message: string | null; createdAt: string }
/** A SmartTravel trip shared through TravelerCore that is not in GoCity yet. */
export interface SharedTrip { id: string; title: string; destination: string | null; country: string | null; startDate: string | null; endDate: string | null; travelers: number; coverUrl: string | null; notes: string | null; budgetTotal: number | null; currency: string | null; platforms: string[]; updatedAt: string }
export interface AuthResult { accessToken: string; refreshToken: string; user: User; /** Present when the API shared this sign-in with TravelerCore (SSO with SmartTravel). */ travelerCoreRefreshToken?: string }
/** `trip` = Full program (joined and paid as a whole); `activity` = Single activity (added to a trip). */
export type OrganizationProgramType = 'activity' | 'trip';
export type ProgramDifficulty = 'easy' | 'moderate' | 'challenging';
export interface ProgramMapStop { latitude: number; longitude: number; name: string; description?: string | null; time?: string | null }
export interface ProgramStop { name?: string; description?: string | null; dayNumber?: number; startTime?: string; endTime?: string; placeName?: string | null; expense?: number }
export interface OrganizationProgram { id: number; organizationId: number; programType: OrganizationProgramType; title: string; description?: string | null; destination?: string | null; durationDays: number; /** Single activities: how long it takes, in minutes. */ durationMinutes?: number | null; /** Single activities: the city, picked like a trip city. */ city?: string | null; cityPlaceId?: string | null; content: Record<string, unknown> | Record<string, unknown>[]; isPublished: boolean; useCount: number; participantCount?: number; isParticipating?: boolean; booking?: ProgramBooking; unreadCount?: number; documentCount?: number; organization?: User; images?: GalleryItem[]; category?: string | null; price?: number | null; currency?: string | null; difficulty?: ProgramDifficulty | null; maxGroupSize?: number | null; languages?: string[] | null; highlights?: string[] | null; included?: string[] | null; excluded?: string[] | null; whatToBring?: string[] | null; meetingPoint?: string | null; meetingLatitude?: number | null; meetingLongitude?: number | null; itineraryStops?: ProgramMapStop[] | null; meetingInstructions?: string | null; departureStartDate?: string | null; departureEndDate?: string | null; depositAmount?: number | null; /** Partial payment as a % of the price (1–99); replaces depositAmount when set. */ depositPercentage?: number | null; /** What a partial payment costs, worked out by the API. */ depositDue?: number | null; documents?: { title: string; url: string }[] | null; cancellationPolicy?: string | null; /** Shown to participants before they leave. */ refundPolicy?: string | null; bookingUrl?: string | null; coverImageId?: number | null; createdAt?: string; updatedAt?: string; moreFromOrganization?: OrganizationProgram[]; /** Groups such as "Hotel stays" or "Food"; the participant picks one option per group and the fees add to the price. */ accommodationGroups?: ProgramAccommodationGroup[]; /** Price and deposit in the signed-in viewer's preferred currency, with the rate to convert other amounts. */ converted?: ProgramConvertedPrice | null }
/** 1 program currency = `rate` units of `currency` (the viewer's preferred currency). */
export interface ProgramConvertedPrice { currency: string; rate: number; rateDate: string | null; price: number | null; depositDue: number | null }
export interface CurrencyOption { code: string; name: string; symbol: string | null }
export interface LanguageOption { code: string; name: string }
/** A group of choices on a program, e.g. "Hotel stays". A required group must be answered to join. */
export interface ProgramAccommodationGroup { id: number; programId?: number; name: string; required: boolean; sortOrder?: number; options: ProgramAccommodation[] }
/** One choice in a group, e.g. "Double room" for 350 on top of the price. `booked`/`spotsLeft` come from the API. */
export interface ProgramAccommodation { id: number; programId?: number; groupId?: number; name: string; fee: number; description?: string | null; capacity?: number | null; sortOrder?: number; booked?: number; spotsLeft?: number | null }
export interface OrganizationAnalytics { totalPrograms: number; publishedPrograms: number; activityPrograms: number; tripPrograms: number; totalParticipants: number; mostJoinedPrograms: OrganizationProgram[] }
/** The user's participation in a program (programs are joined, not copied into a trip). */
export interface ProgramBooking { id: number; programId: number; userId: number; status: 'joined' | 'left'; payment: 'deposit' | 'full'; amountPaid: number; amountDue: number; mockReceiptNumber: string; joinedAt: string; leftAt?: string | null; accommodationSelections?: AccommodationSelection[] | null; accommodationFee?: number | null }
/** What was picked in one accommodation group, as it was when booked. */
export interface AccommodationSelection { groupId: number; groupName: string; optionId: number; optionName: string; fee: number }
export type ProgramBookingPaymentStatus = 'paid' | 'partial' | 'pending' | 'free' | 'refunded';
/** One row of the organizer's booking overview. kind 'checkout' = a checkout started but not paid yet. */
export interface ProgramBookingRow { id: number; kind: 'booking' | 'checkout'; user: (Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> & { avatar?: GalleryItem | null }) | null; status: 'joined' | 'left' | 'checkout'; accommodations: AccommodationSelection[]; accommodationFee: number | null; payment: 'deposit' | 'full'; total: number | null; amountPaid: number; amountDue: number; currency: string; paymentStatus: ProgramBookingPaymentStatus; needsRefund: boolean; refundAmount: number; receipt: string | null; moyasarInvoiceId: string | null; joinedAt: string; leftAt: string | null }
export interface ProgramBookingsOverview { programId: number; currency: string; summary: { participants: number; left: number; collected: number; outstanding: number; refundsNeeded: number; refundAmount: number; pendingCheckouts: number }; bookings: ProgramBookingRow[] }
/** POST /programs/:id/payments: a Moyasar invoice; open `checkoutUrl` to pay. `amount` is in the smallest unit (halalas). */
export interface ProgramCheckout extends ProgramPaymentRecord { checkoutUrl: string; amountDueAfter: number; returnUrl: string }
export type ProgramPaymentStatus = 'initiated' | 'paid' | 'failed' | 'refunded' | 'voided';
export interface ProgramPaymentRecord { id: number; programId: number; status: ProgramPaymentStatus; payment: 'deposit' | 'full'; amount: number; currency: string; displayAmount: number; /** The same payment in the program's own currency (differs from `currency` when it was converted). */ programAmount?: number; programCurrency?: string; exchangeRate?: number | null; moyasarInvoiceId: string | null; moyasarPaymentId: string | null; sourceType: string | null; message: string | null; bookingId: number | null; accommodationSelections?: AccommodationSelection[] | null; accommodationFee?: number | null; paidAt: string | null; createdAt: string }
/** One message in a program's group chat (members: the organizer and current participants). */
export interface ProgramChatMessage { id: number; programId: number; authorId: number; content: string; image: { id: number; url: string } | null; isOrganizer: boolean; createdAt: string; author: { id: number; firstName: string; lastName: string; organizationName: string | null; avatarUrl: string | null } | null }
export type ProgramDocumentVisibility = 'participants' | 'public';
/** A file attached to a program. `locked`: listed for a non-participant, who can't open it. */
export interface ProgramDocument { id: number; programId: number; title: string; description: string | null; category: string | null; visibility: ProgramDocumentVisibility; position: number; mimeType: string; extension: string; size: number; createdAt: string; updatedAt: string; locked: boolean }
export interface ProgramParticipant extends ProgramBooking { user: Pick<User, 'id' | 'firstName' | 'lastName' | 'email'> & { avatar?: GalleryItem | null } }
export interface AppNotification { id: number; title: string; body: string; type: string; data?: Record<string, string> | null; readAt?: string | null; createdAt: string }
export interface TripMessage { id: number; tripId: number; authorId: number | null; content: string; sharedTripId?: number | null; sharedTrip?: Pick<Trip, 'id' | 'name' | 'city' | 'startDate' | 'endDate' | 'coverUrl'> | null; sharedActivityId?: number | null; sharedActivity?: Pick<Activity, 'id' | 'name' | 'kind' | 'dayNumber' | 'startTime' | 'endTime' | 'placeName' | 'expense'> | null; sharedIdeaId?: number | null; sharedIdea?: Pick<Activity, 'id' | 'name' | 'dayNumber' | 'startTime' | 'endTime' | 'placeName'> & { status: 'open' | 'accepted' | 'rejected' }; createdAt: string; author?: Pick<User, 'id' | 'firstName' | 'lastName' | 'avatarUrl'> | null }

// ── Google Places (through the backend; the API key never reaches the browser) ──
export interface CitySuggestion { placeId: string; name: string; description: string | null; fullText: string }
export interface Hotel { placeId: string; name: string; address: string | null; latitude: number | null; longitude: number | null; rating: number | null; userRatingCount: number | null; priceLevel: number | null; photoUrl: string | null; websiteUri: string | null; googleMapsUri: string | null; phone: string | null }
// ── Day route (GET /trips/:id/route) ──
export interface RouteStop { index: number; kind: 'activity' | 'hotel'; activityId: number | null; name: string; place: string | null; startTime: string | null; endTime: string | null; latitude: number; longitude: number; /** client-side fallback only */ transportation?: Activity['transportation'] }
export interface RouteLeg { from: number; to: number; mode: NonNullable<Activity['transportation']>; status: 'ok' | 'no_route' | 'failed'; distanceMeters: number | null; durationSeconds: number | null; polyline: string | null; transit: string | null; gapMinutes: number | null; late: boolean }
export interface DayRoute { day: number; date: string; includeHotel: boolean; stops: RouteStop[]; legs: RouteLeg[]; missing: { id: number; name: string; startTime: string }[]; totalDistanceMeters: number; totalDurationSeconds: number; routingAvailable: boolean; warnings: string[] }

// ── Booking (flights & eSIMs via the backend) ──
export interface PlacePhoto { url: string; attribution: string | null; attributionUrl: string | null }
export interface FlightPlace { code: string; type: 'city' | 'airport'; name: string; cityCode: string | null; cityName: string | null; countryCode: string | null; countryName: string | null; airportName: string | null; latitude: number | null; longitude: number | null }
export interface FlightOffer { price: number; currency: string; airline: { code: string; name: string; logoUrl: string } | null; flightNumber: string | null; departureAt: string; returnAt: string | null; departureDate: string; returnDate: string | null; originAirport: string | null; destinationAirport: string | null; stops: number; returnStops: number | null; durationMinutes: number | null; returnDurationMinutes: number | null; totalDurationMinutes?: number | null; originAirportName?: string | null; originCityName?: string | null; destinationAirportName?: string | null; destinationCityName?: string | null; agency?: string | null; arrivalAt?: string | null; returnArrivalAt?: string | null; aircraft?: string | null; operatingAirline?: { code: string; name: string; logoUrl: string } | null; layovers?: Layover[]; returnLayovers?: Layover[]; baggageIncluded?: boolean | null; discountPercent?: number | null; bookingUrl: string; ctaLabel: string }
/** A change of planes on the way (overnight / visaRequired: warnings to show). */
export interface Layover { airport: string; cityName: string | null; durationMinutes: number | null; overnight: boolean; visaRequired: boolean }
/** GET /booking/inspiration: "Where can I go?" cards (fares found recently). */
export interface InspireItem { destination: FlightPlace | null; destinationCode: string; price: number; currency: string; departDate: string | null; returnDate: string | null; airline: { code: string; name: string; logoUrl: string } | null; flightNumber: string | null; transfers: number | null; photo: PlacePhoto | null; title: string | null; deal: boolean; bookingUrl: string }
export interface Inspiration { origin: FlightPlace | null; originSource: 'query' | 'home' | 'ip' | 'none'; currency: string; cheapest: InspireItem[]; deals: InspireItem[]; message: string | null }
export interface BudgetFlights { origin: FlightPlace | null; currency: string; max: number; items: InspireItem[]; message: string | null }
/** GET /booking/flights/calendar: cheapest one-way fare found recently per departure day. */
export interface CalendarDay { date: string; price: number; currency: string; airline: { code: string; name: string; logoUrl: string } | null; flightNumber: string | null; transfers: number | null; returnDate: string | null; cheapest: boolean; bookingUrl: string }
export interface FlightCalendar { originCode: string; destinationCode: string; month: string; currency: string; tripDays: number | null; pricesAvailable: boolean; message: string | null; days: CalendarDay[]; cheapestPrice: number | null }
export interface FlightPrices { provider: { name: string; logoUrl: string }; route: { origin: FlightPlace | null; destination: FlightPlace | null; originCode: string; destinationCode: string; departDate: string; returnDate: string | null; adults: number }; destinationPhotos: PlacePhoto[]; currency: string; pricesAvailable: boolean; message: string | null; datesMatched: 'exact' | 'month'; offers: FlightOffer[]; searchUrl: string }
export interface Country { code: string; name: string; flagEmoji: string; flagUrl: string }
export interface EsimPlan { id: number | null; provider: string; providerLogo: string | null; network: string | null; title: string; dataMb: number | null; isUnlimited: boolean; dataLabel: string | null; validityDays: number; price: number; currency: string; url: string; notes: string | null; networks?: { name: string; speeds: string[] }[] | null; voiceMinutes?: number | null; smsCount?: number | null; rechargeable?: boolean | null; activationPolicy?: string | null; info?: string[] | null; source: 'airalo_api' | 'manual'; checkedAt: string }
export interface EsimList { country: Country | null; photos: PlacePhoto[]; plans: EsimPlan[]; plansSource: 'airalo_api' | 'manual' | 'none'; message: string | null; items: { provider: string; providerLogo: string; title: string; description: string; highlights: string[]; ctaLabel: string; url: string }[] }
export interface Traveller { userId: number; firstName: string; lastName: string; avatarUrl: string | null; isMe: boolean; homeAirportCode: string | null }
export interface TravellerFlights { origin: FlightPlace | null; originCode: string; travellers: Traveller[]; pricesAvailable: boolean; message: string | null; datesMatched: 'exact' | 'month'; offers: FlightOffer[]; searchUrl: string }
export interface TripFlights { destination: FlightPlace | null; departDate: string; returnDate: string; currency: string; groups: TravellerFlights[]; withoutAirport: Traveller[]; atDestination: Traveller[] }
/** Google place card (GET /places/details/:placeId). */
export interface PlaceDetails { placeId: string; name: string; category: string | null; summary: string | null; address: string | null; latitude: number | null; longitude: number | null; rating: number | null; userRatingCount: number | null; priceLevel: number | null; phone: string | null; websiteUri: string | null; googleMapsUri: string | null; openNow: boolean | null; weeklyHours: string[]; hoursOnDate: string | null; photos: PlacePhoto[]; reviews: { author: string | null; rating: number | null; text: string | null; when: string | null }[]; amenities: string[] }
export interface TripBooking { tripId: number; tripName: string; destination: FlightPlace | null; departDate: string; returnDate: string; adults: number; country: Country | null; photos: PlacePhoto[]; esims: EsimList; myHomeAirport: FlightPlace | null }

/** A place for an activity, from GET /places/search (always has coordinates). */
export interface PlaceResult { placeId: string; name: string; address: string | null; category: string | null; latitude: number; longitude: number; rating: number | null; googleMapsUri: string | null }
export interface HotelPage { hotels: Hotel[]; nextPageToken: string | null }

// ── Legal ──
export type LegalKind = 'privacy-policy' | 'terms';
export interface LegalDocument { id: number; type: 'privacy_policy' | 'terms_of_use'; version: string; title: string; content: string; effectiveDate: string; isCurrent: boolean }
export interface LegalVersion { version: string; title: string; effectiveDate: string; isCurrent: boolean; createdAt: string }
export interface LegalAcceptance { currentVersion: string | null; acceptedVersion: string | null; acceptedAt: string | null; needsAcceptance: boolean }
export interface LegalStatus { terms: LegalAcceptance; privacy: LegalAcceptance; needsAcceptance: boolean }

// ── Favorites ──
export type FavoriteType = 'trip' | 'activity' | 'hotel' | 'place' | 'program';
/** trip/activity: targetId is our id; hotel/place: the Google placeId. available=false when deleted or no longer visible. */
export interface Favorite { id: number; type: FavoriteType; targetId: string; title: string; subtitle: string | null; imageUrl: string | null; available: boolean; tripId: number | null; mapsUrl: string | null; createdAt: string }
export type FavoriteCounts = Record<FavoriteType | 'all', number>;
export interface FavoritePage { items: Favorite[]; counts: FavoriteCounts; page: number; limit: number; total: number }

// ── Expenses ──
export type ExpenseCategory = 'hotel' | 'activity' | 'transport' | 'food' | 'shopping' | 'other';
export interface Expense { id: number; tripId: number; title: string; amount: number; currency: string | null; category: ExpenseCategory; date: string | null; notes: string | null; paidById: number | null; paidBy?: User | null; isHotelStay: boolean; /** null = added in GoCity; e.g. "smarttravel" = added there (read-only here). */ origin?: string | null }
export interface ExpenseSummary { total: number; perPerson: number; travelersCount: number; activitiesTotal: number; expensesTotal: number; budgetTotal: number | null; remainingBudget: number | null; byCategory: { category: ExpenseCategory; total: number }[]; byPayer: { userId: number | null; name: string; total: number }[]; currencies: string[]; /** Display currency: every total is converted into it. */ currency?: string; /** The trip's own currency (budget, activity costs). */ tripCurrency?: string; rateDate?: string | null; /** Each expense in the display currency (null = no exchange rate). */ converted?: { id: number; amount: number | null }[]; otherCurrencies?: { currency: string; total: number }[] }

/** The API sends `myRole`; older code used `role`. */
export const roleOf = (trip: Trip): Role | undefined => trip.myRole ?? trip.role;
export const canEdit = (trip: Trip) => roleOf(trip) === 'owner' || roleOf(trip) === 'editor';

export interface Paged<T> { items: T[]; meta: { page: number; limit: number; total: number; totalPages: number } }
export interface AdminOverview { users: number; travellers: number; agencies: number; admins: number; trips: number; publicTrips: number; disabledUsers?: number; newUsers30d?: number; newTrips30d?: number; linkTrips?: number }
export interface AdminEsimPlan { id: number; countryCode: string; provider: string; title: string; dataMb: number | null; isUnlimited: boolean; validityDays: number; price: number; currency: string; url: string; notes: string | null; isActive: boolean; createdAt?: string; updatedAt?: string }
export interface User { createdAt?: string }
export interface Trip { createdAt?: string }
export interface Trip { currency?: string }
/** The shared TravelerCore trip (same trip in SmartTravel); null until it is shared. */
export interface Trip { coreTripId?: string | null }

/** GET /booking/app-link: tracked "Get the Aviasales app" links; available=false hides the banner. */
export interface AppLink { available: boolean; url: string | null; iosUrl: string | null; androidUrl: string | null }
