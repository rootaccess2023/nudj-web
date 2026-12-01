# Nudj authentication: implementation brief for review

Nudj is a job-application tracker. Two repos:

- **nudj-rails** (backend): Rails 8.1 JSON API, PostgreSQL, Devise + `devise-jwt` (JWT in `Authorization: Bearer`), `jwt` gem 3.x, Minitest.
- **nudj-expo** (mobile): Expo SDK 57 / React Native 0.86, Expo Router, TypeScript, `expo-secure-store`, `expo-apple-authentication`, `@react-native-google-signin/google-signin` 16 (free "Original" module, no Firebase), `expo-crypto`.

There are four ways to get a session: email/password **sign up**, email/password **log in**, **Continue with Google** and **Continue with Apple**. The two social buttons both sign in and sign up. Every path ends the same way: Rails returns `{ user, token }` (`token` is a Nudj JWT), and the app stores the token and uses the returned `user` directly.

**What I'd like reviewed:** security of token verification, account linking and rate limiting; correctness under concurrency; anything that deviates from current best practice for native Apple/Google sign-in; and places the code could be simpler.

---

## 1. Shared session model (all four flows)

- **JWT:** issued by `devise-jwt`, signed with `DEVISE_JWT_SECRET_KEY`, valid for **30 days**. Its `sub` is the user's public 8-character `slug`, never the numeric id.
  - Production refuses to boot without `DEVISE_JWT_SECRET_KEY`. The fallback to `secret_key_base` remains only in development, test and the Docker asset build (`SECRET_KEY_BASE_DUMMY`).
- **Which endpoints issue one:** only paths listed in `devise-jwt`'s `dispatch_requests`: `POST /auth/login`, `/auth/signup`, `/auth/google`, `/auth/apple` and `/auth/{google,apple}/link`. Controllers call `sign_in(user, store: false)` and read the prepared token from the Warden env.
- **Revocation:** `DELETE /auth/logout` adds the token's `jti` to `jwt_denylists`, which is checked on every authenticated request. A daily Solid Queue job (`PruneJwtDenylistJob`, `config/recurring.yml`) deletes rows whose `exp` has passed.
- **User JSON:** `UserSerializer` returns exactly `{ slug, first_name, last_name, email }`, never ids or auth fields.
- **App storage:** the JWT goes in SecureStore (Keychain/Keystore) under `nudj.auth.token` (`localStorage` on web dev only). Provider ID tokens are never stored.
- **App start:**
  1. `AuthProvider` reads the stored JWT and calls `GET /auth/me`.
  2. A `401` clears the token and the user is signed out.
  3. A network failure shows a "can't reach server" retry screen instead of logging the user out.
- **Mid-session 401:** if any request sent with the token gets a `401`, `apiRequest` calls a handler registered by `AuthProvider`. It clears the stored token and sets the state to unauthenticated, but only if the rejected token is still the current one, so a stale request can't sign out a newer session.
- **Navigation:** Expo Router `Stack.Protected` guards switch between the `(auth)` and `(tabs)` groups when the auth state changes. No screen navigates manually after login.
- **Error shape:** auth errors are `{ error, code }` (`Auth::Error`, rescued in `BaseController`). Validation errors are `{ error: "Validation failed", errors: { field: [...] } }`. The app shows server messages for 401/403/409/422/429 and generic messages for 5xx, offline and timeouts (15s). Non-object JSON error bodies are treated as `{}`.

## 2. Rate limits

Rails 8 `rate_limit`, each 10 requests per 3 minutes, returning `429 { error }`. Counters live in `Rails.cache` (Solid Cache in production). Each limit has an explicit `name:`, and counters are scoped per controller.

| Endpoint | Per IP | Per email (`user[email]`, trimmed and downcased) |
|---|---|---|
| `POST /auth/login` | yes | yes |
| `POST /auth/signup` | yes | no |
| `POST /auth/google`, `/auth/apple`, `/auth/{google,apple}/link` | yes, one shared counter | `/link` only |
| `DELETE /auth/account` | yes | per user instead |

Known trade-off: 10 wrong passwords for an email lock that account's password login for up to 3 minutes, from any IP.

## 3. Email/password sign up

1. The app (`signup.tsx`) validates first/last name, email, password (8+ characters) and confirmation on the client.
2. It sends `POST /api/v1/auth/signup` with `{ user: { first_name, last_name, email, password, password_confirmation } }`.
3. Rails runs `User.new(...).save` with Devise `:validatable`: unique case-insensitive email, password 8–128, names required and at most 100 characters.
4. Success is `201 { user, token }`. Failure is `422` with field errors, which the app maps onto fields.
5. Emails are **not verified** (no `:confirmable`).

## 4. Email/password log in

1. The app sends `POST /api/v1/auth/login` with `{ user: { email, password } }`.
2. Rails calls `User.authenticate(email, password)`, which returns the user or `nil`:
   - It looks the user up with Devise's `find_for_authentication` (case-insensitive, trimmed).
   - It checks the password only if the user has one.
   - For an unknown email, or a user with no password, it still runs one bcrypt comparison against a dummy hash (created once with Devise's `Encryptor.digest`, same cost). Response times then don't reveal which emails have a password account.
3. Success is `200 { user, token }`. Failure is `401 { error: "Invalid email or password.", code: "invalid_credentials" }`, the same for an unknown email or a wrong password.
4. Accounts created through Google/Apple have **no password** (`encrypted_password = ""`). Devise never accepts a password against a blank hash, so email/password login always fails for them. There is no placeholder password.

## 5. Continue with Google (sign in or sign up)

**App:**
1. `GoogleSignin.configure({ webClientId, iosClientId })` with the default scopes (`openid email profile`) and no `offlineAccess`.
2. `hasPlayServices()` then `signIn()`. The app takes `response.data.idToken` and immediately calls `GoogleSignin.signOut()`, so no Google session stays on the device.
3. A cancel returns silently. Missing Play Services shows a specific message, and other failures show a generic one.
4. It sends `POST /api/v1/auth/google` with `{ id_token }`.
5. The button is shown only when `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` is set (plus `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` on iOS). `app.config.js` derives the iOS URL scheme for the config plugin from the iOS client ID.

**Rails (`Auth::IdToken.verify(:google, token)`):**
- `JWT.decode` with `algorithms: RS256` and keys from `https://www.googleapis.com/oauth2/v3/certs`.
- `iss` must be `accounts.google.com` or `https://accounts.google.com`.
- `aud` must be in `GOOGLE_ALLOWED_AUDIENCES`, a comma-separated allowlist. This is the **web** client ID, because native sign-in with `webClientId` issues tokens with that audience.
- Expiry is checked with 30 seconds of leeway, and `iss aud sub exp iat` are required.
- The email is used only if `email_verified` is true.
- **No nonce:** the free module can't set one (only the paid "Universal" module supports a nonce).
- If no audiences are configured, the endpoint returns `503` instead of accepting tokens.

Then `Auth::SocialSignIn` runs (section 7). It returns `201` for a new account and `200` for a returning one.

## 6. Continue with Apple (sign in or sign up)

**App (iOS only, shown when `AppleAuthentication.isAvailableAsync()` is true):**
1. Generate 32 random bytes as the raw nonce (hex), and compute its SHA-256 (hex).
2. Call `signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce: sha256 })`. Apple embeds the hashed nonce in the identity token.
3. `ERR_REQUEST_CANCELED` is a silent cancel.
4. Send `POST /api/v1/auth/apple` with `{ id_token, nonce: <raw>, full_name?: { given_name, family_name } }`. Apple gives the app the name only on the **first** authorization, and it's never in the token.

**Rails (`Auth::IdToken.verify(:apple, token, nonce:)`):**
- Same checks as Google, using keys from `https://appleid.apple.com/auth/keys`.
- `iss` must be `https://appleid.apple.com`, and `aud` must be in `APPLE_ALLOWED_AUDIENCES` (the iOS bundle ID `com.polo.revilo19.nudjexpo`).
- The nonce must match: the raw nonce is at least 16 characters and `secure_compare(claims.nonce, SHA256_hex(raw))`.
- The email may be a Hide My Email relay address and **may be missing on later sign-ins**, so returning users are matched by `sub` alone.

## 7. Account resolution (`Auth::SocialSignIn`): shared by Google and Apple

`social_identities` holds `(user_id, provider ['apple'|'google'], provider_uid = sub, provider_email)`, with:
- a unique index on `(provider, provider_uid)`
- a unique index on `(user_id, provider)`, so at most one account per provider per user
- a check constraint on `provider`

No provider tokens or profile data are stored.

1. **Known identity** (matched on `provider` + `sub`): sign in its user and refresh `provider_email` if a new verified email arrived.
2. **New identity, no verified email:** `422 email_required`.
3. **New identity whose verified email belongs to an existing user:** `409 account_linking_required`, with `{ email, sign_in_methods: ["password","google",…] }`. Accounts are **never merged by email alone**: Nudj doesn't verify signup emails, so auto-linking would allow account pre-hijacking.
4. **Otherwise:** in one transaction, create the User and the SocialIdentity. The user has no password. Names come from the app-supplied first-authorization name, then the token's claims, then "Nudj"/"User".
5. **Races:** a `RecordNotUnique` or "has already been taken" error is retried once. The retry finds the row the concurrent request created and signs into that account, instead of creating a duplicate or returning a false 409.

**Linking (the 409 case, account has a password):**
1. The app shows "Connect your Google/Apple account": the email (read-only) and a password field. The provider token stays in memory only.
2. It sends `POST /api/v1/auth/{provider}/link` with `{ id_token, nonce?, user: { email, password } }`.
3. Rails re-verifies the provider token **and** `User.authenticate(email, password)` in the same request, so linking proves control of both accounts.
4. It then attaches the identity (`SocialSignIn.call(identity:, link_to: user)`) and returns `{ user, token }`.
5. Possible errors:
   - `401 invalid_credentials`
   - `409 identity_in_use` (the identity belongs to another user)
   - `409 provider_already_linked` (this user already has a different account from that provider)
   - linking the same identity twice is a no-op

A Nudj JWT alone can't link: there's deliberately no "link while logged in" endpoint, so a stolen session can't attach an attacker's provider account. If the existing account has no password (it uses the other provider), the app says "Continue with Apple/Google instead".

## 8. Error codes (auth endpoints)

| Code | Status | Meaning |
|---|---|---|
| `invalid_token` | 401 | Bad signature, issuer, audience, expiry, required claims or nonce |
| `invalid_credentials` | 401 | Wrong email or password (`/login`, `/link`) |
| `account_linking_required` | 409 | Verified email belongs to an existing account |
| `identity_in_use` | 409 | Provider account linked to another user |
| `provider_already_linked` | 409 | User already has another account from this provider |
| `email_required` | 422 | No verified email to create an account |
| `provider_unavailable` | 503 | Audiences not configured, or signing keys unreachable |
| `reauthentication_required` | 403 | Account deletion needs `apple` or `password` proof |
| `incorrect_password` | 403 | Wrong password when deleting the account |
| `reauthentication_failed` | 403 | Apple re-auth token invalid or for another Apple account |
| (none) | 400 | Missing `id_token`, `nonce` or `user` params |
| (none) | 429 | Rate limited |

## 9. Account deletion (relevant to Apple)

`DELETE /api/v1/auth/account` (authenticated) deletes the user, their job applications and their linked identities.

1. The app first sends it with no proof. The server answers `403 reauthentication_required` with `reauthenticate_with: "apple" | "password"`.
2. **Users with an Apple identity** must sign in with Apple again (even if they have a password). The app sends `{ apple: { id_token, nonce, authorization_code } }`.
   - Rails checks the token's `sub` matches the stored Apple identity.
   - It exchanges the code at `https://appleid.apple.com/auth/token` (the client secret is an ES256 JWT signed with the `.p8` key from `APPLE_TEAM_ID`, `APPLE_KEY_ID` and `APPLE_PRIVATE_KEY`).
   - It revokes the refresh token at `/auth/revoke`.
   - If Apple fails, the error is logged and the account is deleted anyway.
3. **Other password users** send `{ password }`. **Google-only users** need only their session.
4. Re-authentication failures are 403, never 401, so the app doesn't treat them as an expired session.
5. Deleting a user in ActiveAdmin does **not** revoke Apple tokens; its delete confirmations warn about this.

## 10. Signing keys

- `Auth::IdToken` passes a loader to `JWT.decode(..., jwks: loader)`.
- The loader caches `{ keys, fetched_at }` in `Rails.cache` for 1 hour.
- It refetches when nothing is cached, or when `jwt` reports an unknown `kid` and the last fetch is over 5 minutes old. Made-up `kid`s therefore can't make Rails hammer Apple or Google.
- Fetching uses `Net::HTTP` over TLS with 5-second timeouts. A failure returns `503 provider_unavailable`.

## 11. Logging and secrets

- `filter_parameters` covers `token` (including `id_token`), `nonce`, `password` and `email`.
- The app holds only public client IDs; there are no client secrets in the bundle.
- Rails needs `GOOGLE_ALLOWED_AUDIENCES`, `APPLE_ALLOWED_AUDIENCES` and `DEVISE_JWT_SECRET_KEY`, plus the three `APPLE_*` variables for deletion.

## 12. Tests (Minitest, 223 runs, no network)

- Tests sign tokens with a locally generated RSA key standing in for the providers' keys, so the real `JWT.decode` path runs.
- **Verifier:** valid, expired, wrong audience, wrong issuer, forged signature, `alg: none`, HS256, missing claims, nonce mismatch, missing, short or unhashed nonce, missing configuration, and key fetch failure.
- **Key cache:** TTL, refetch throttling, and fetch failure.
- **Integration:**
  - signup and login, Google/Apple signup and returning login, and Apple login without email or name
  - the 409 for the same email, linking success and failures
  - every rate limit, including per-email limits across IPs
  - social-only users unable to use password login
  - `User.authenticate` running exactly one bcrypt comparison on each miss path
  - logout revocation, account deletion paths, ActiveAdmin warnings, and no numeric ids in responses
- **Concurrency:** a simulated race (the first lookup misses while a concurrent request commits) returns the other request's account. A failed identity insert rolls back the new user.

## 13. Known limitations and open questions

1. **Android Google uses a deprecated SDK.** The free module uses the legacy `play-services-auth` `GoogleSignInClient`, which Google has deprecated in favour of Credential Manager. The paid Universal module uses Credential Manager and supports a nonce.
2. **No nonce for Google** (library limitation). Is signature + `aud` + `exp` + `email_verified` sufficient?
3. **No email verification and no password reset.** Social-only users can't add a password yet.
4. **Placeholder name.** Apple users who decline to share their name become "Nudj User", and there's no profile-edit screen.
5. **Short Apple token lifetime.** If the user takes too long on the link password screen, `/link` fails with `invalid_token` and they must start again.
6. **30-day JWTs** with no refresh token. Logout revokes only the current token, and a password change doesn't revoke older tokens.
7. **Rate limits are per IP** (users behind a shared carrier IP share them), plus the per-email lockout trade-off above.
8. **Solid Queue** must run in production (`SOLID_QUEUE_IN_PUMA` or `bin/jobs`) for the denylist pruning job.

---

## Appendix: key source files

### `nudj-rails/app/services/auth/id_token.rb`

```ruby
require "net/http"

module Auth
  # Verifies an Apple or Google ID token with the `jwt` gem: RS256 signature
  # against the provider's published keys, issuer, audience (an allowlist from
  # ENV), expiry and, for Apple, the nonce. Returns an Identity built only from
  # the verified claims; raises Auth::Error otherwise.
  #
  #   Auth::IdToken.verify(:google, id_token)
  #   Auth::IdToken.verify(:apple, id_token, nonce: raw_nonce)
  module IdToken
    # `email` is set only when the provider marks it verified.
    Identity = Data.define(:provider, :uid, :email, :first_name, :last_name)

    PROVIDERS = {
      # Google's `aud` is the OAuth client ID the app passes as `webClientId`.
      # The free native Google Sign-In module can't set a nonce.
      google: {
        keys_url: "https://www.googleapis.com/oauth2/v3/certs",
        issuers: %w[accounts.google.com https://accounts.google.com],
        audiences_env: "GOOGLE_ALLOWED_AUDIENCES",
        nonce: false
      },
      # Apple's `aud` is the iOS bundle ID. The app sends Apple the SHA-256 of
      # a random nonce and Rails the raw value, binding the token to it. The
      # name is never in the token and the email may be missing on later
      # sign-ins, so returning users are recognised by `sub` alone.
      apple: {
        keys_url: "https://appleid.apple.com/auth/keys",
        issuers: %w[https://appleid.apple.com],
        audiences_env: "APPLE_ALLOWED_AUDIENCES",
        nonce: true
      }
    }.freeze

    KEYS_TTL = 1.hour
    # Refetch keys for an unknown key id (rotation) at most this often, so
    # tokens with made-up key ids can't make us hammer the provider.
    KEYS_REFRESH_INTERVAL = 5.minutes
    MIN_NONCE_LENGTH = 16
    LEEWAY = 30 # seconds of clock skew tolerated on exp

    class << self
      # Replaceable in tests so no request reaches Apple or Google.
      attr_writer :key_loader

      def verify(provider, id_token, nonce: nil)
        config = PROVIDERS.fetch(provider)
        audiences = ENV.fetch(config[:audiences_env], "").split(",").map(&:strip).reject(&:empty?)
        raise Error.unavailable if audiences.empty?
        raise Error.invalid_token unless id_token.is_a?(String) && id_token.present?

        claims, _header = JWT.decode(
          id_token, nil, true,
          algorithms: %w[RS256], jwks: key_loader(provider),
          iss: config[:issuers], verify_iss: true,
          aud: audiences, verify_aud: true,
          verify_expiration: true, leeway: LEEWAY,
          required_claims: %w[iss aud sub exp iat]
        )
        raise Error.invalid_token unless claims["sub"].is_a?(String) && claims["sub"].present?
        raise Error.invalid_token if config[:nonce] && !nonce_matches?(claims["nonce"], nonce)

        email_verified = claims["email_verified"].in?([ true, "true" ])
        Identity.new(
          provider: provider.to_s,
          uid: claims["sub"],
          email: (claims["email"].to_s.strip.downcase.presence if email_verified),
          first_name: claims["given_name"],
          last_name: claims["family_name"]
        )
      rescue JWT::DecodeError
        raise Error.invalid_token
      end

      private

      def nonce_matches?(claimed, raw)
        raw.is_a?(String) && raw.length >= MIN_NONCE_LENGTH && claimed.is_a?(String) &&
          ActiveSupport::SecurityUtils.secure_compare(claimed, Digest::SHA256.hexdigest(raw))
      end

      def key_loader(provider)
        @key_loader || ->(options) { signing_keys(provider, refresh: options[:kid_not_found]) }
      end

      # The provider's JWKS, cached in Rails.cache.
      def signing_keys(provider, refresh: false)
        cache_key = "auth/signing_keys/#{provider}"
        cached = Rails.cache.read(cache_key)
        refetch = cached.nil? || (refresh && cached[:fetched_at] < KEYS_REFRESH_INTERVAL.ago)
        return cached[:keys] unless refetch

        keys = fetch_keys(PROVIDERS.fetch(provider)[:keys_url])
        Rails.cache.write(cache_key, { keys: keys, fetched_at: Time.current }, expires_in: KEYS_TTL)
        keys
      end

      def fetch_keys(url)
        uri = URI(url)
        response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 5) do |http|
          http.get(uri.request_uri)
        end
        raise "HTTP #{response.code}" unless response.is_a?(Net::HTTPSuccess)

        JSON.parse(response.body)
      rescue StandardError => error
        Rails.logger.warn("[auth] Could not fetch signing keys from #{uri&.host}: #{error.class}")
        raise Error.unavailable
      end
    end
  end
end
```

### `nudj-rails/app/services/auth/social_sign_in.rb`

```ruby
module Auth
  # Signs in the User behind a verified Apple/Google identity (Auth::IdToken).
  #
  # - Known identity: signs in its User.
  # - New identity: creates a passwordless User (see User#password_set?) with it.
  # - New identity whose email belongs to an existing User: raises
  #   Error.linking_required. Accounts are never merged by email alone (an
  #   attacker could have pre-registered that email with a password).
  # - With `link_to:` (a User the caller authenticated with their password in
  #   the same request): connects the identity to that User instead.
  class SocialSignIn
    Result = Data.define(:user, :created)

    FALLBACK_NAMES = { first_name: "Nudj", last_name: "User" }.freeze

    def self.call(...) = new(...).call

    # profile: optional { first_name:, last_name: } the app received from the
    # provider on first authorization (Apple only sends the name once). Used
    # only to name a new account, never to identify anyone.
    def initialize(identity:, profile: {}, link_to: nil)
      @identity = identity
      @profile = profile.to_h.symbolize_keys
      @link_to = link_to
    end

    def call
      attempts = 0
      begin
        attempts += 1
        @link_to ? link : sign_in_existing || sign_up
      rescue ActiveRecord::RecordNotUnique, ActiveRecord::RecordInvalid => error
        # A concurrent request created this identity (or an account with this
        # email) first. Retry once: the lookups now see that row.
        raise unless attempts < 2 && (error.is_a?(ActiveRecord::RecordNotUnique) || taken?(error.record))

        retry
      end
    end

    private

    def find_identity = SocialIdentity.find_by(provider: @identity.provider, provider_uid: @identity.uid)

    def sign_in_existing
      social_identity = find_identity
      return unless social_identity

      email = @identity.email
      social_identity.update!(provider_email: email) if email && social_identity.provider_email != email
      Result.new(user: social_identity.user, created: false)
    end

    def sign_up
      email = @identity.email
      raise Error.email_required unless email

      existing_user = User.find_by(email: email)
      if existing_user
        # A concurrent request may have just created this account for this very
        # identity; otherwise the email belongs to someone who must link first.
        result = sign_in_existing
        raise Error.linking_required(existing_user) unless result

        return result
      end

      user = User.new(email: email, first_name: name(:first_name), last_name: name(:last_name), without_password: true)
      ActiveRecord::Base.transaction do
        user.save!
        user.social_identities.create!(provider: @identity.provider, provider_uid: @identity.uid, provider_email: email)
      end
      Result.new(user: user, created: true)
    end

    def link
      existing = find_identity
      raise Error.identity_in_use if existing && existing.user_id != @link_to.id

      unless existing
        raise Error.provider_already_linked if @link_to.social_identities.exists?(provider: @identity.provider)

        @link_to.social_identities.create!(provider: @identity.provider, provider_uid: @identity.uid,
                                           provider_email: @identity.email)
      end
      Result.new(user: @link_to, created: false)
    end

    # The app-supplied name wins, then the token's, then a placeholder.
    def name(part)
      candidates = [ @profile[part], @identity.public_send(part) ].map { |value| value.to_s.squish.first(100).presence }
      candidates.compact.first || FALLBACK_NAMES.fetch(part)
    end

    def taken?(record) = record.errors.details.values.flatten.any? { |detail| detail[:error] == :taken }
  end
end
```

### `nudj-rails/app/services/auth/error.rb`

```ruby
module Auth
  # A sign-in failure the API reports as-is: `message` is safe to show users,
  # `code` lets the app tell cases apart, `details` are extra response fields.
  class Error < StandardError
    attr_reader :status, :code, :details

    def initialize(message, status:, code:, details: {})
      super(message)
      @status = status
      @code = code
      @details = details
    end

    def self.invalid_token
      new("We couldn't verify your sign-in. Please try again.", status: :unauthorized, code: "invalid_token")
    end

    def self.invalid_credentials
      new("Invalid email or password.", status: :unauthorized, code: "invalid_credentials")
    end

    def self.unavailable
      new("This sign-in option isn't available right now. Please try again later.",
          status: :service_unavailable, code: "provider_unavailable")
    end

    def self.email_required
      new("We couldn't get a verified email address from your account. Please try another sign-in option.",
          status: :unprocessable_content, code: "email_required")
    end

    # Only raised with a provider-verified email, so the caller owns this
    # email and may learn how its account signs in.
    def self.linking_required(user)
      new("You already have a Nudj account with this email. Log in to connect it.",
          status: :conflict, code: "account_linking_required",
          details: { email: user.email, sign_in_methods: user.sign_in_methods })
    end

    # Account deletion needs fresh proof of identity: "apple" or "password".
    # 403, not 401: the app treats a 401 as an expired session and signs out.
    def self.reauthentication_required(method)
      new("Confirm it's you to delete your account.", status: :forbidden, code: "reauthentication_required",
          details: { reauthenticate_with: method })
    end

    def self.incorrect_password
      new("That password isn't right. Please try again.", status: :forbidden, code: "incorrect_password")
    end

    def self.reauthentication_failed
      new("We couldn't confirm it's you. Please try again.", status: :forbidden, code: "reauthentication_failed")
    end

    def self.identity_in_use
      new("This account is already connected to a different Nudj account.", status: :conflict, code: "identity_in_use")
    end

    def self.provider_already_linked
      new("Your Nudj account is already connected to a different account from this provider.",
          status: :conflict, code: "provider_already_linked")
    end
  end
end
```

### `nudj-rails/app/services/auth/apple_revocation.rb`

```ruby
require "net/http"

module Auth
  # Revokes a user's Sign in with Apple authorization when they delete their
  # account (App Store guideline 5.1.1(v)): exchanges the fresh authorization
  # code from the app for a refresh token, then revokes that token.
  #
  # Never raises. Deletion goes ahead either way, so failures are logged and
  # `call` returns false. Needs APPLE_TEAM_ID, APPLE_KEY_ID and
  # APPLE_PRIVATE_KEY (the .p8 file's contents); the client ID is the bundle
  # ID, the first entry of APPLE_ALLOWED_AUDIENCES.
  module AppleRevocation
    BASE_URL = "https://appleid.apple.com".freeze

    class << self
      def call(authorization_code)
        tokens = post("/auth/token", code: authorization_code, grant_type: "authorization_code")
        refresh_token = tokens["refresh_token"]
        raise "Apple returned no refresh token" if refresh_token.blank?

        post("/auth/revoke", token: refresh_token, token_type_hint: "refresh_token")
        true
      rescue StandardError => error
        Rails.logger.error("[auth] Apple token revocation failed: #{error.class}: #{error.message}")
        false
      end

      # A short-lived ES256 JWT signed with the Sign in with Apple key.
      def client_secret
        key = OpenSSL::PKey::EC.new(ENV.fetch("APPLE_PRIVATE_KEY").gsub("\\n", "\n"))
        now = Time.current.to_i
        JWT.encode(
          { iss: ENV.fetch("APPLE_TEAM_ID"), iat: now, exp: now + 300, aud: BASE_URL, sub: client_id },
          key, "ES256", kid: ENV.fetch("APPLE_KEY_ID")
        )
      end

      private

      def client_id = ENV.fetch("APPLE_ALLOWED_AUDIENCES").split(",").first.strip

      def post(path, form)
        uri = URI("#{BASE_URL}#{path}")
        body = URI.encode_www_form(form.merge(client_id: client_id, client_secret: client_secret))
        response = Net::HTTP.start(uri.host, uri.port, use_ssl: true, open_timeout: 5, read_timeout: 5) do |http|
          http.post(uri.path, body, "Content-Type" => "application/x-www-form-urlencoded")
        end
        # Apple's error bodies are like {"error":"invalid_grant"}: no tokens.
        raise "#{path} returned HTTP #{response.code} #{response.body.to_s.first(200)}" unless response.is_a?(Net::HTTPSuccess)

        response.body.present? ? JSON.parse(response.body) : {}
      end
    end
  end
end
```

### `nudj-rails/app/controllers/api/v1/base_controller.rb`

```ruby
# JSON-only base for the mobile API. Inherits from ActionController::API, so
# there is no cookie session, CSRF or browser check; users authenticate with a
# `Authorization: Bearer <jwt>` header handled by devise-jwt's Warden strategy.
module Api
  module V1
    class BaseController < ActionController::API
      # Require explicit root keys (e.g. `{ "job_application": { ... } }`);
      # an unwrapped body should be a 400, not silently wrapped.
      wrap_parameters false

      rescue_from ::Auth::Error do |error|
        render json: { error: error.message, code: error.code, **error.details }, status: error.status
      end

      rescue_from ActionController::ParameterMissing do |error|
        render json: { error: error.message }, status: :bad_request
      end

      # Also covers records that exist but belong to another user, since all
      # lookups are scoped through current_user.
      rescue_from ActiveRecord::RecordNotFound do
        render json: { error: "Not found." }, status: :not_found
      end

      # Catch-all for unknown /api/v1 paths, so clients always get JSON.
      def route_not_found
        render json: { error: "Not found." }, status: :not_found
      end

      private

      # Archived applications are read-only (409 Conflict). Archiving again
      # stays idempotent and is handled by the destroy action itself.
      def reject_archived!(job_application)
        return unless job_application.archived?

        render json: { error: "This application is archived and can't be changed." }, status: :conflict
      end

      # Unlike Devise's `authenticate_user!`, never redirects: always 401 JSON.
      def authenticate_api_user!
        render json: { error: "You need to log in to continue." }, status: :unauthorized unless current_user
      end

      # The client's IANA time zone from the X-Time-Zone header (e.g.
      # "Europe/London"), used for "today"/"tomorrow". Falls back to the app zone.
      def request_time_zone
        name = request.headers["X-Time-Zone"].to_s
        (ActiveSupport::TimeZone[name] if name.present?) || Time.zone
      end

      # Response for `rate_limit ... with: :render_rate_limited` on auth endpoints.
      def render_rate_limited
        render json: { error: "Too many attempts. Please wait a few minutes and try again." },
               status: :too_many_requests
      end

      # `rate_limit by:` key for endpoints that take `user[email]`, so password
      # guessing against one account is limited across IP addresses too.
      def rate_limit_email
        user = params[:user]
        user[:email].to_s.strip.downcase if user.is_a?(ActionController::Parameters)
      end

      def render_validation_errors(record)
        render json: { error: "Validation failed", errors: record.errors.to_hash(true) },
               status: :unprocessable_content
      end

      def render_user(user, status: :ok, token: nil)
        body = { user: UserSerializer.new(user).as_json }
        body[:token] = token if token
        render json: body, status: status
      end

      # Signs the user in for this request only (no session) so devise-jwt
      # dispatches a token, and returns that token.
      def sign_in_and_issue_token(user)
        sign_in(user, store: false)
        request.env[Warden::JWTAuth::Hooks::PREPARED_TOKEN_ENV_KEY]
      end
    end
  end
end
```

### `nudj-rails/app/controllers/api/v1/auth/sessions_controller.rb`

```ruby
module Api
  module V1
    module Auth
      class SessionsController < BaseController
        before_action :authenticate_api_user!, only: %i[destroy me]
        rate_limit to: 10, within: 3.minutes, only: :create, name: "ip", with: :render_rate_limited
        rate_limit to: 10, within: 3.minutes, only: :create, name: "email", by: :rate_limit_email,
                   with: :render_rate_limited

        # POST /api/v1/auth/login
        def create
          credentials = params.expect(user: %i[email password])
          user = User.authenticate(credentials[:email], credentials[:password])
          raise ::Auth::Error.invalid_credentials unless user

          render_user(user, token: sign_in_and_issue_token(user))
        end

        # DELETE /api/v1/auth/logout
        # The token in the Authorization header is added to JwtDenylist by
        # devise-jwt's revocation middleware once this action returns.
        def destroy
          head :no_content
        end

        # GET /api/v1/auth/me
        def me
          render_user(current_user)
        end
      end
    end
  end
end
```

### `nudj-rails/app/controllers/api/v1/auth/registrations_controller.rb`

```ruby
module Api
  module V1
    module Auth
      class RegistrationsController < BaseController
        rate_limit to: 10, within: 3.minutes, only: :create, name: "ip", with: :render_rate_limited

        # POST /api/v1/auth/signup
        def create
          user = User.new(signup_params)

          if user.save
            render_user(user, status: :created, token: sign_in_and_issue_token(user))
          else
            render_validation_errors(user)
          end
        end

        private

        def signup_params
          params.expect(user: %i[first_name last_name email password password_confirmation])
        end
      end
    end
  end
end
```

### `nudj-rails/app/controllers/api/v1/auth/social_controller.rb`

```ruby
module Api
  module V1
    module Auth
      # Sign in / sign up with Apple or Google. The app sends the provider's ID
      # token; it is verified server-side and only its verified claims are used.
      # Responses match /auth/login and /auth/signup: `{ user, token }`.
      class SocialController < BaseController
        rate_limit to: 10, within: 3.minutes, name: "ip", with: :render_rate_limited
        # The /link actions take a password.
        rate_limit to: 10, within: 3.minutes, only: %i[link_google link_apple], name: "email", by: :rate_limit_email,
                   with: :render_rate_limited

        rescue_from ActiveRecord::RecordInvalid do |error|
          render_validation_errors(error.record)
        end

        # POST /api/v1/auth/google  { id_token }
        def google
          sign_in_with(google_identity)
        end

        # POST /api/v1/auth/apple  { id_token, nonce, full_name: { given_name, family_name } }
        def apple
          name = params.permit(full_name: %i[given_name family_name])[:full_name] || {}
          sign_in_with(apple_identity, profile: { first_name: name[:given_name], last_name: name[:family_name] })
        end

        # POST /api/v1/auth/google/link  { id_token, user: { email, password } }
        def link_google
          link_and_sign_in(google_identity)
        end

        # POST /api/v1/auth/apple/link  { id_token, nonce, user: { email, password } }
        def link_apple
          link_and_sign_in(apple_identity)
        end

        private

        def google_identity = ::Auth::IdToken.verify(:google, params.expect(:id_token))

        def apple_identity = ::Auth::IdToken.verify(:apple, params.expect(:id_token), nonce: params.expect(:nonce))

        def sign_in_with(identity, profile: {})
          result = ::Auth::SocialSignIn.call(identity: identity, profile: profile)
          render_user(result.user, status: result.created ? :created : :ok, token: sign_in_and_issue_token(result.user))
        end

        # Linking requires the Nudj password in the same request, so a stolen
        # Nudj JWT can never be used to attach someone else's Apple/Google account.
        def link_and_sign_in(identity)
          credentials = params.expect(user: %i[email password])
          user = User.authenticate(credentials[:email], credentials[:password])
          raise ::Auth::Error.invalid_credentials unless user

          ::Auth::SocialSignIn.call(identity: identity, link_to: user)
          render_user(user, token: sign_in_and_issue_token(user))
        end
      end
    end
  end
end
```

### `nudj-rails/app/controllers/api/v1/auth/accounts_controller.rb`

```ruby
module Api
  module V1
    module Auth
      # Account deletion (App Store guideline 5.1.1(v)). The user confirms it's
      # them first: with Sign in with Apple if they have an Apple identity (its
      # fresh authorization code is needed to revoke Apple's tokens), otherwise
      # with their password. Google-only users have neither, so their session
      # token is enough.
      class AccountsController < BaseController
        before_action :authenticate_api_user!
        rate_limit to: 10, within: 3.minutes, name: "ip", with: :render_rate_limited
        rate_limit to: 10, within: 3.minutes, name: "user", by: -> { current_user.slug }, with: :render_rate_limited

        # DELETE /api/v1/auth/account
        #   { password } or { apple: { id_token, nonce, authorization_code } }
        def destroy
          apple_identity = current_user.social_identities.find_by(provider: "apple")
          if apple_identity
            reauthenticate_with_apple(apple_identity)
          elsif current_user.password_set?
            reauthenticate_with_password
          end

          current_user.destroy!
          head :no_content
        end

        private

        def reauthenticate_with_password
          raise ::Auth::Error.reauthentication_required("password") if params[:password].blank?
          raise ::Auth::Error.incorrect_password unless current_user.valid_password?(params[:password])
        end

        def reauthenticate_with_apple(apple_identity)
          raise ::Auth::Error.reauthentication_required("apple") if params[:apple].blank?

          apple = params.expect(apple: %i[id_token nonce authorization_code])
          identity = ::Auth::IdToken.verify(:apple, apple[:id_token], nonce: apple[:nonce])
          raise ::Auth::Error.reauthentication_failed unless identity.uid == apple_identity.provider_uid

          # Logs and returns false if Apple fails; the account is deleted anyway.
          ::Auth::AppleRevocation.call(apple[:authorization_code])
        rescue ::Auth::Error => error
          # An invalid Apple token is a failed confirmation, not an expired session.
          raise error unless error.status == :unauthorized

          raise ::Auth::Error.reauthentication_failed
        end
      end
    end
  end
end
```

### `nudj-rails/app/models/user.rb`

```ruby
# Nudj mobile app user. Authenticates against the JSON API with JWTs
# (see Api::V1::Auth). Separate from AdminUser, which is ActiveAdmin-only.
#
# Users who sign up with Apple/Google (Auth::SocialSignIn) have no password:
# `encrypted_password` stays blank, and Devise never accepts any password
# against a blank hash, so email/password login fails until one is set.
class User < ApplicationRecord
  include Sluggable

  devise :database_authenticatable, :validatable,
         :jwt_authenticatable, jwt_revocation_strategy: JwtDenylist,
         password_length: 8..128

  has_many :job_applications, dependent: :destroy
  has_many :social_identities, dependent: :destroy

  normalizes :first_name, :last_name, with: ->(value) { value.strip }

  validates :first_name, :last_name, presence: true, length: { maximum: 100 }

  # Set only by Auth::SocialSignIn to create an account without a password.
  # Never permitted from request params.
  attribute :without_password, :boolean, default: false

  # Use the public slug, not the numeric id, as the JWT `sub` claim.
  def self.find_for_jwt_authentication(sub) = find_by(slug: sub)

  # The user with this email and password, or nil. Unknown emails and
  # passwordless (social-only) users still run one bcrypt comparison, so
  # response times don't reveal which emails have a password account.
  def self.authenticate(email, password)
    user = find_for_authentication(email: email)
    if user&.password_set?
      user if user.valid_password?(password)
    else
      Devise::Encryptor.compare(self, dummy_password_hash, password.to_s)
      nil
    end
  end

  def self.dummy_password_hash = @dummy_password_hash ||= Devise::Encryptor.digest(self, SecureRandom.hex(32))
  private_class_method :dummy_password_hash

  def jwt_subject = slug

  def password_set? = encrypted_password.present?

  # e.g. ["password", "apple", "google"]. Uses loaded social_identities if present.
  def sign_in_methods
    providers = social_identities.map(&:provider).sort
    password_set? ? [ "password", *providers ] : providers
  end

  protected

  # Devise::Models::Validatable: requires a password on create and whenever
  # one is being changed. Skipped only for passwordless social sign-ups.
  def password_required?
    return false if without_password && password.nil? && password_confirmation.nil?

    super
  end
end
```

### `nudj-rails/app/models/social_identity.rb`

```ruby
# An Apple or Google account linked to a User, identified by the provider's
# stable subject (`sub`). Never serialized: clients only ever see the User.
class SocialIdentity < ApplicationRecord
  PROVIDERS = %w[apple google].freeze

  belongs_to :user

  validates :provider, inclusion: { in: PROVIDERS }
  validates :provider_uid, presence: true, length: { maximum: 255 },
                           uniqueness: { scope: :provider }
  validates :provider, uniqueness: { scope: :user_id }
  validates :provider_email, length: { maximum: 255 }
end
```

### `nudj-rails/db/migrate/20261010120000_create_social_identities.rb`

```ruby
# frozen_string_literal: true

# Apple/Google accounts a User signs in with. Only the provider's stable
# subject (`sub`) and the email it reported are kept: no tokens, no profile data.
class CreateSocialIdentities < ActiveRecord::Migration[8.1]
  PROVIDERS = %w[apple google].freeze

  def change
    create_table :social_identities do |t|
      t.references :user, null: false, foreign_key: true, index: false
      t.string :provider, null: false
      t.string :provider_uid, null: false
      t.string :provider_email

      t.timestamps
    end

    add_index :social_identities, %i[provider provider_uid], unique: true
    # At most one account per provider per user.
    add_index :social_identities, %i[user_id provider], unique: true
    add_check_constraint :social_identities,
      "provider IN (#{PROVIDERS.map { |provider| "'#{provider}'" }.join(', ')})",
      name: "social_identities_provider_valid"
  end
end
```

### `nudj-rails/config/initializers/devise.rb` (JWT section)

```ruby
  config.jwt do |jwt|
    # Production must set its own signing key. The fallback remains for
    # development/test and the Docker image's asset build (SECRET_KEY_BASE_DUMMY),
    # which runs this initializer without real secrets.
    jwt.secret = ENV.fetch("DEVISE_JWT_SECRET_KEY") do
      if Rails.env.production? && ENV["SECRET_KEY_BASE_DUMMY"].blank?
        raise "DEVISE_JWT_SECRET_KEY must be set in production"
      end

      Rails.application.secret_key_base
    end
    jwt.dispatch_requests = [
      [ "POST", %r{\A/api/v1/auth/login\z} ],
      [ "POST", %r{\A/api/v1/auth/signup\z} ],
      [ "POST", %r{\A/api/v1/auth/(google|apple)(/link)?\z} ]
    ]
    jwt.revocation_requests = [
      [ "DELETE", %r{\A/api/v1/auth/logout\z} ]
    ]
    jwt.expiration_time = 30.days.to_i
  end
```

### `nudj-expo/src/services/api.ts`

```ts
import type { FieldErrors } from '@/types/api';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const TIMEOUT_MS = 15_000;

export const MESSAGES = {
  offline: "Couldn't connect. Check your internet connection and try again.",
  timeout: 'Nudj is taking too long to respond. Please try again.',
  server: 'Something went wrong on our side. Please try again in a moment.',
  generic: 'Something went wrong. Please try again.',
  notFound: "We couldn't find that. It may have been removed.",
} as const;

export class ApiError extends Error {
  constructor(
    /** Safe to show to users. */
    message: string,
    /** HTTP status, or 0 when the server could not be reached. */
    readonly status: number,
    readonly fieldErrors: FieldErrors = {},
    /** The parsed error body, for errors that carry more than a message (e.g. a `code`). */
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Device IANA time zone (e.g. "Europe/London"), so the server knows what "today" means. */
function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function logInDev(message: string, details: unknown) {
  if (__DEV__) console.warn(`[api] ${message}`, details);
}

/** A user-facing message for a failed response; server messages are kept where they're meant for users. */
function messageFor(status: number, serverMessage: unknown): string {
  const server = typeof serverMessage === 'string' && serverMessage.trim() ? serverMessage : null;
  if (status >= 500) return MESSAGES.server;
  if (status === 404) return MESSAGES.notFound;
  // 401 (e.g. "Invalid email or password."), 403 (re-authentication), 409 (archived), 422 and 429 (rate limited)
  // messages are written for users.
  if ([401, 403, 409, 422, 429].includes(status) && server) return server;
  return MESSAGES.generic;
}

let onUnauthorized: ((token: string) => void) | null = null;

/**
 * Registers what to do when the server rejects the session token (expired or
 * revoked) on an authenticated request. Returns a function that unregisters it.
 */
export function setUnauthorizedHandler(handler: (token: string) => void): () => void {
  onUnauthorized = handler;
  return () => {
    if (onUnauthorized === handler) onUnauthorized = null;
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  token?: string | null;
};

/**
 * JSON request against the Rails API. Throws ApiError with a user-facing
 * message on network failures, timeouts, malformed responses and HTTP errors;
 * technical details are logged in development only.
 */
export async function apiRequest<T>(path: string, { method = 'GET', body, token }: RequestOptions = {}): Promise<T> {
  if (!API_URL) {
    throw new ApiError('EXPO_PUBLIC_API_URL is not set. Add it to .env.development (or .env.production) and restart Expo.', 0);
  }

  const timeZone = deviceTimeZone();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(timeZone && { 'X-Time-Zone': timeZone }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    const timedOut = controller.signal.aborted;
    logInDev(`${method} ${path} failed`, error);
    throw new ApiError(timedOut ? MESSAGES.timeout : MESSAGES.offline, 0);
  } finally {
    clearTimeout(timeout);
  }

  let data: unknown = null;
  if (response.status !== 204) {
    const text = await response.text().catch(() => '');
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (error) {
        // e.g. an HTML error page from a proxy or a crashed server.
        logInDev(`${method} ${path} returned non-JSON (${response.status})`, error);
        throw new ApiError(response.ok ? MESSAGES.generic : messageFor(response.status, null), response.status);
      }
    }
  }

  if (!response.ok) {
    logInDev(`${method} ${path} → ${response.status}`, data);
    if (response.status === 401 && token) onUnauthorized?.(token);
    // Error bodies are normally objects, but a proxy can return any JSON value.
    const body = isRecord(data) ? data : {};
    const fieldErrors = isRecord(body.errors) ? (body.errors as FieldErrors) : {};
    throw new ApiError(messageFor(response.status, body.error), response.status, fieldErrors, body);
  }

  return data as T;
}
```

### `nudj-expo/src/services/social-auth.ts`

```ts
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';

import type { ProviderCredential } from '@/types/auth';

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim();
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();

/** A provider sign-in failure with a message that is safe to show to users. */
export class SocialAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SocialAuthError';
  }
}

function logInDev(message: string, details: unknown) {
  if (__DEV__) console.warn(`[social-auth] ${message}`, details);
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error && 'code' in error ? String(error.code) : undefined;
}

// --- Google -------------------------------------------------------------------

/** Google needs the web client ID (the ID token's audience), plus the iOS client ID on iOS. */
export const isGoogleSignInConfigured =
  (Platform.OS === 'android' || Platform.OS === 'ios') &&
  !!GOOGLE_WEB_CLIENT_ID &&
  (Platform.OS !== 'ios' || !!GOOGLE_IOS_CLIENT_ID);

let googleConfigured = false;

/**
 * Shows the native Google account picker and returns its ID token, or null if
 * the user cancelled. Only basic profile/email scopes are requested.
 */
export async function getGoogleCredential(): Promise<ProviderCredential | null> {
  if (!googleConfigured) {
    GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, iosClientId: GOOGLE_IOS_CLIENT_ID });
    googleConfigured = true;
  }

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    const response = await GoogleSignin.signIn();
    if (!isSuccessResponse(response)) return null;

    const { idToken } = response.data;
    // Nudj only needs this one ID token; don't keep a Google session on the device,
    // so the account picker shows again next time.
    GoogleSignin.signOut().catch(() => {});
    if (!idToken) throw new SocialAuthError("Couldn't sign in with Google. Please try again.");
    return { provider: 'google', idToken };
  } catch (error) {
    if (error instanceof SocialAuthError) throw error;
    if (isErrorWithCode(error)) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED || error.code === statusCodes.IN_PROGRESS) return null;
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new SocialAuthError('Google sign-in needs Google Play Services. Update them and try again.');
      }
    }
    logInDev('Google sign-in failed', error);
    throw new SocialAuthError("Couldn't sign in with Google. Check your internet connection and try again.");
  }
}

// --- Apple --------------------------------------------------------------------

/** Sign in with Apple is offered on iOS only, when the device supports it. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return false;
  return AppleAuthentication.isAvailableAsync().catch(() => false);
}

function randomNonce(): string {
  return Array.from(Crypto.getRandomBytes(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Shows the native Sign in with Apple sheet and returns the identity token,
 * or null if the user cancelled. Apple embeds the SHA-256 of a fresh random
 * nonce in the token; Rails checks it against the raw nonce sent alongside.
 */
export async function getAppleCredential(): Promise<ProviderCredential | null> {
  const nonce = randomNonce();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);

  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new SocialAuthError("Couldn't sign in with Apple. Please try again.");

    // Apple only shares the name on the first authorization.
    const givenName = credential.fullName?.givenName?.trim() || undefined;
    const familyName = credential.fullName?.familyName?.trim() || undefined;
    return {
      provider: 'apple',
      idToken: credential.identityToken,
      nonce,
      fullName: givenName || familyName ? { given_name: givenName, family_name: familyName } : null,
      authorizationCode: credential.authorizationCode,
    };
  } catch (error) {
    if (error instanceof SocialAuthError) throw error;
    if (errorCode(error) === 'ERR_REQUEST_CANCELED') return null;
    logInDev('Apple sign-in failed', error);
    throw new SocialAuthError("Couldn't sign in with Apple. Check your internet connection and try again.");
  }
}
```

### `nudj-expo/src/services/auth.ts`

```ts
import { apiRequest } from '@/services/api';
import type {
  AccountDeletionProof,
  AuthResponse,
  LoginParams,
  ProviderCredential,
  SignupParams,
  User,
} from '@/types/auth';

/** Request body for /auth/google and /auth/apple (and their /link variants). */
function providerBody(credential: ProviderCredential) {
  if (credential.provider === 'google') return { id_token: credential.idToken };
  return {
    id_token: credential.idToken,
    nonce: credential.nonce,
    ...(credential.fullName && { full_name: credential.fullName }),
  };
}

export const authService = {
  signup: (user: SignupParams) => apiRequest<AuthResponse>('/api/v1/auth/signup', { method: 'POST', body: { user } }),

  login: (user: LoginParams) => apiRequest<AuthResponse>('/api/v1/auth/login', { method: 'POST', body: { user } }),

  logout: (token: string) => apiRequest<null>('/api/v1/auth/logout', { method: 'DELETE', token }),

  /** Signs in (or signs up) with a verified Apple/Google identity. */
  socialSignIn: (credential: ProviderCredential) =>
    apiRequest<AuthResponse>(`/api/v1/auth/${credential.provider}`, { method: 'POST', body: providerBody(credential) }),

  /** Connects an Apple/Google identity to an existing account, proven with its password, and signs in. */
  linkSocial: (credential: ProviderCredential, user: LoginParams) =>
    apiRequest<AuthResponse>(`/api/v1/auth/${credential.provider}/link`, {
      method: 'POST',
      body: { ...providerBody(credential), user },
    }),

  /** Deletes the account. Without `proof` the server replies 403 naming the proof it needs. */
  deleteAccount: (token: string, proof?: AccountDeletionProof) =>
    apiRequest<null>('/api/v1/auth/account', { method: 'DELETE', token, body: proof }),

  me: (token: string) => apiRequest<{ user: User }>('/api/v1/auth/me', { token }).then((data) => data.user),
};
```

### `nudj-expo/src/context/auth-context.tsx`

```ts
import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, setUnauthorizedHandler } from '@/services/api';
import { authService } from '@/services/auth';
import { tokenStorage } from '@/services/token-storage';
import type {
  AccountDeletionProof,
  AuthResponse,
  LoginParams,
  ProviderCredential,
  SignupParams,
  User,
} from '@/types/auth';

type AuthState =
  | { status: 'loading'; user: null; token: null }
  | { status: 'unauthenticated'; user: null; token: null }
  | { status: 'authenticated'; user: User; token: string }
  /** A token is stored but the server couldn't be reached to verify it. */
  | { status: 'unreachable'; user: null; token: null; message: string };

export type AuthContextValue = AuthState & {
  login: (params: LoginParams) => Promise<void>;
  signup: (params: SignupParams) => Promise<void>;
  /** Signs in (or up) with an Apple/Google ID token. */
  socialSignIn: (credential: ProviderCredential) => Promise<void>;
  /** Connects an Apple/Google identity to the account these credentials prove, then signs in. */
  linkSocialAndSignIn: (credential: ProviderCredential, params: LoginParams) => Promise<void>;
  logout: () => Promise<void>;
  /** Permanently deletes the account, then signs out. Throws ApiError (e.g. 403 when proof is needed). */
  deleteAccount: (proof?: AccountDeletionProof) => Promise<void>;
  /** Re-checks the stored session (after an `unreachable` start). */
  retrySession: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

const signedOut: AuthState = { status: 'unauthenticated', user: null, token: null };

/** Checks the stored token against /me and returns the resulting auth state. */
async function resolveStoredSession(): Promise<AuthState> {
  const token = await tokenStorage.get().catch(() => null);
  if (!token) return signedOut;

  try {
    const user = await authService.me(token);
    return { status: 'authenticated', user, token };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      // The server rejected the token: sign out.
      await tokenStorage.clear();
      return signedOut;
    }
    // Offline or server trouble: keep the token and let the user retry,
    // rather than showing the login screen as if they were signed out.
    const message = error instanceof ApiError ? error.message : 'Something went wrong. Please try again.';
    return { status: 'unreachable', user: null, token: null, message };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null, token: null });

  // Restore the session on startup.
  useEffect(() => {
    let cancelled = false;
    resolveStoredSession().then((next) => {
      if (!cancelled) setState(next);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // A request made with the session token was rejected (expired or revoked):
  // sign out locally so the route guards return to the login screen. Only if
  // it is still the current token: a stale request from a previous session
  // must not sign out a new one.
  useEffect(
    () =>
      setUnauthorizedHandler((rejectedToken) => {
        tokenStorage
          .get()
          .then((stored) => (stored === rejectedToken ? tokenStorage.clear() : undefined))
          .catch(() => {});
        setState((current) => (current.token === rejectedToken ? signedOut : current));
      }),
    [],
  );

  const retrySession = useCallback(async () => {
    setState(await resolveStoredSession());
  }, []);

  const startSession = useCallback(async ({ token, user }: AuthResponse) => {
    await tokenStorage.set(token);
    setState({ status: 'authenticated', user, token });
  }, []);

  const login = useCallback(
    async (params: LoginParams) => startSession(await authService.login(params)),
    [startSession],
  );

  const signup = useCallback(
    async (params: SignupParams) => startSession(await authService.signup(params)),
    [startSession],
  );

  const socialSignIn = useCallback(
    async (credential: ProviderCredential) => startSession(await authService.socialSignIn(credential)),
    [startSession],
  );

  const linkSocialAndSignIn = useCallback(
    async (credential: ProviderCredential, params: LoginParams) =>
      startSession(await authService.linkSocial(credential, params)),
    [startSession],
  );

  const logout = useCallback(async () => {
    if (state.token) {
      // Best effort: revoke server-side, but always sign out locally.
      await authService.logout(state.token).catch(() => {});
    }
    await tokenStorage.clear();
    setState(signedOut);
  }, [state.token]);

  const deleteAccount = useCallback(
    async (proof?: AccountDeletionProof) => {
      if (!state.token) return;
      await authService.deleteAccount(state.token, proof);
      await tokenStorage.clear();
      setState(signedOut);
    },
    [state.token],
  );

  const value = useMemo(
    () => ({ ...state, login, signup, socialSignIn, linkSocialAndSignIn, logout, deleteAccount, retrySession }),
    [state, login, signup, socialSignIn, linkSocialAndSignIn, logout, deleteAccount, retrySession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
```

### `nudj-expo/src/components/social-auth.tsx`

```ts
import { GoogleSigninButton } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-error';
import { TextField } from '@/components/text-field';
import { colors, radius, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, MESSAGES } from '@/services/api';
import {
  getAppleCredential,
  getGoogleCredential,
  isAppleSignInAvailable,
  isGoogleSignInConfigured,
  SocialAuthError,
} from '@/services/social-auth';
import type { ProviderCredential, SocialProvider } from '@/types/auth';

const PROVIDER_NAMES: Record<SocialProvider, string> = { apple: 'Apple', google: 'Google' };
const BUTTON_HEIGHT = 50;

/** A sign-in waiting for the existing account's password before the provider is connected. */
type PendingLink = { credential: ProviderCredential; email: string };

/** The 409 body when the provider's email already belongs to a Nudj account, or null. */
function linkingConflict(error: unknown): { email: string; sign_in_methods: unknown[] } | null {
  if (!(error instanceof ApiError) || error.body.code !== 'account_linking_required') return null;
  const { email, sign_in_methods } = error.body;
  if (typeof email !== 'string') return null;
  return { email, sign_in_methods: Array.isArray(sign_in_methods) ? sign_in_methods : [] };
}

function messageFor(error: unknown): string {
  return error instanceof SocialAuthError || error instanceof ApiError ? error.message : MESSAGES.generic;
}

type SocialAuthProps = {
  /** Disables the provider buttons, e.g. while the email form is submitting. */
  disabled?: boolean;
  /** The screen's email/password form, shown below the provider buttons. */
  children: ReactNode;
};

/**
 * "Continue with Apple / Google" above an "or" separator and the screen's
 * email form, used by both login and signup: the same buttons sign users in
 * or create their account. If the provider's email already belongs to a Nudj
 * account, the user must enter that account's password to connect it.
 */
export function SocialAuth({ disabled = false, children }: SocialAuthProps) {
  const { socialSignIn, linkSocialAndSignIn } = useAuth();
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<SocialProvider | null>(null);
  const [pendingLink, setPendingLink] = useState<PendingLink | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    isAppleSignInAvailable().then((available) => {
      if (!cancelled) setAppleAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const busy = disabled || pendingProvider !== null;

  async function signIn(provider: SocialProvider) {
    if (busy) return;
    setError(null);
    setPendingProvider(provider);
    let credential: ProviderCredential | null = null;
    try {
      credential = provider === 'apple' ? await getAppleCredential() : await getGoogleCredential();
      if (!credential) return; // Cancelled: nothing to report.
      await socialSignIn(credential);
      // Navigation happens automatically: the root layout's guards switch to (tabs).
    } catch (caught) {
      const conflict = linkingConflict(caught);
      if (credential && conflict?.sign_in_methods.includes('password')) {
        setPendingLink({ credential, email: conflict.email });
      } else if (conflict) {
        // The account has no password (it signs in with the other provider).
        const other = conflict.sign_in_methods.find((method): method is SocialProvider => method === 'apple' || method === 'google');
        const otherName = other ? PROVIDER_NAMES[other] : 'your usual sign-in method';
        setError(`${conflict.email} already has a Nudj account. Continue with ${otherName} instead.`);
      } else {
        setError(messageFor(caught));
      }
    } finally {
      setPendingProvider(null);
    }
  }

  if (pendingLink) {
    return (
      <LinkAccount
        pendingLink={pendingLink}
        onLink={(password) => linkSocialAndSignIn(pendingLink.credential, { email: pendingLink.email, password })}
        onCancel={() => {
          setPendingLink(null);
          setError(null);
        }}
      />
    );
  }

  if (!appleAvailable && !isGoogleSignInConfigured) return children;

  return (
    <>
      <FormError message={error} />
      {appleAvailable && (
        <ProviderButton loading={pendingProvider === 'apple'} disabled={busy}>
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
            cornerRadius={radius.md}
            style={styles.providerButton}
            onPress={() => signIn('apple')}
          />
        </ProviderButton>
      )}
      {isGoogleSignInConfigured && (
        <ProviderButton loading={pendingProvider === 'google'} disabled={busy}>
          <GoogleSigninButton
            size={GoogleSigninButton.Size.Wide}
            color={GoogleSigninButton.Color.Light}
            style={styles.providerButton}
            disabled={busy}
            onPress={() => signIn('google')}
          />
        </ProviderButton>
      )}
      <View style={styles.separator} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={styles.rule} />
        <Text style={typography.label}>OR</Text>
        <View style={styles.rule} />
      </View>
      {children}
    </>
  );
}

/** Wraps an official provider button with Nudj's disabled and loading states. */
function ProviderButton({ loading, disabled, children }: { loading: boolean; disabled: boolean; children: ReactNode }) {
  return (
    <View
      style={[styles.providerWrap, disabled && !loading && styles.disabled, { pointerEvents: disabled ? 'none' : 'auto' }]}
      accessibilityState={{ disabled, busy: loading }}>
      {children}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator color={colors.primary} />
        </View>
      )}
    </View>
  );
}

type LinkAccountProps = {
  pendingLink: PendingLink;
  onLink: (password: string) => Promise<void>;
  onCancel: () => void;
};

/** Proves ownership of the existing account with its password, then connects the provider. */
function LinkAccount({ pendingLink, onLink, onCancel }: LinkAccountProps) {
  const [password, setPassword] = useState('');
  const [linking, setLinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const provider = PROVIDER_NAMES[pendingLink.credential.provider];
  const canSubmit = password.length > 0 && !linking;

  async function handleSubmit() {
    setError(null);
    setLinking(true);
    try {
      await onLink(password);
    } catch (caught) {
      setError(messageFor(caught));
      setLinking(false);
    }
  }

  return (
    <>
      <Text style={typography.heading}>Connect your {provider} account</Text>
      <Text style={[typography.body, styles.muted]}>
        You already have a Nudj account with {pendingLink.email}. Enter its password to connect {provider}. After
        that, Continue with {provider} logs you straight in.
      </Text>
      <FormError message={error} />
      <TextField label="Email" value={pendingLink.email} editable={false} autoComplete="email" textContentType="username" />
      <TextField
        label="Password"
        password
        value={password}
        onChangeText={setPassword}
        placeholder="Your Nudj password"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        autoFocus
        onSubmitEditing={canSubmit ? handleSubmit : undefined}
        editable={!linking}
      />
      <Button label={`Connect ${provider} and log in`} onPress={handleSubmit} loading={linking} disabled={!canSubmit} />
      <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={linking} />
    </>
  );
}

const styles = StyleSheet.create({
  providerWrap: {
    height: BUTTON_HEIGHT,
    justifyContent: 'center',
  },
  providerButton: {
    width: '100%',
    height: BUTTON_HEIGHT,
  },
  disabled: {
    opacity: 0.5,
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  muted: {
    color: colors.textSecondary,
  },
});
```

### `nudj-expo/src/components/delete-account.tsx`

```ts
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { FormError } from '@/components/form-error';
import { TextField } from '@/components/text-field';
import { Card, Section } from '@/components/ui';
import { colors, spacing, typography } from '@/constants/theme';
import { useAuth } from '@/hooks/use-auth';
import { ApiError, MESSAGES } from '@/services/api';
import { getAppleCredential, isAppleSignInAvailable, SocialAuthError } from '@/services/social-auth';
import type { AccountDeletionProof } from '@/types/auth';

type Step = 'idle' | 'confirm' | 'password';

/** The proof the server asked for (403 reauthentication_required), or null. */
function requiredProof(error: unknown): 'apple' | 'password' | null {
  if (!(error instanceof ApiError) || error.body.code !== 'reauthentication_required') return null;
  const method = error.body.reauthenticate_with;
  return method === 'apple' || method === 'password' ? method : null;
}

function messageFor(error: unknown): string {
  return error instanceof ApiError || error instanceof SocialAuthError ? error.message : MESSAGES.generic;
}

/**
 * Permanent account deletion (App Store guideline 5.1.1(v)). The first request
 * carries no proof; the server answers with the proof it needs: Sign in with
 * Apple again (so it can revoke Apple's tokens) or the account password.
 */
export function DeleteAccount() {
  const { deleteAccount } = useAuth();
  const [step, setStep] = useState<Step>('idle');
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function attempt(proof?: AccountDeletionProof) {
    setError(null);
    setDeleting(true);
    try {
      await deleteAccount(proof);
      // Signed out: the root layout's guards return to the login screen.
    } catch (caught) {
      setDeleting(false);
      const needed = proof ? null : requiredProof(caught);
      if (needed === 'password') setStep('password');
      else if (needed === 'apple') await confirmWithApple();
      else setError(messageFor(caught));
    }
  }

  async function confirmWithApple() {
    if (!(await isAppleSignInAvailable())) {
      setError('Your account uses Sign in with Apple. Delete it from the Nudj app on your iPhone.');
      return;
    }
    try {
      const credential = await getAppleCredential();
      if (credential?.provider !== 'apple') return; // Cancelled.
      if (!credential.authorizationCode) {
        setError("Couldn't confirm with Apple. Please try again.");
        return;
      }
      await attempt({
        apple: { id_token: credential.idToken, nonce: credential.nonce, authorization_code: credential.authorizationCode },
      });
    } catch (caught) {
      setError(messageFor(caught));
    }
  }

  function cancel() {
    setStep('idle');
    setPassword('');
    setError(null);
  }

  return (
    <Section title="Delete account">
      <Card>
        {step === 'idle' ? (
          <>
            <Text style={[typography.body, styles.muted]}>
              Permanently delete your Nudj account and all your job applications.
            </Text>
            <Button label="Delete account" variant="danger" onPress={() => setStep('confirm')} />
          </>
        ) : (
          <View style={styles.form}>
            <Text style={typography.body}>
              {step === 'password'
                ? 'Enter your password to confirm.'
                : "This permanently deletes your account and all your job applications. You can't undo this."}
            </Text>
            <FormError message={error} />
            {step === 'password' && (
              <TextField
                label="Password"
                password
                value={password}
                onChangeText={setPassword}
                autoComplete="current-password"
                textContentType="password"
                autoFocus
                editable={!deleting}
              />
            )}
            <Button
              label="Delete my account"
              variant="danger"
              loading={deleting}
              disabled={step === 'password' && !password}
              onPress={() => (step === 'password' ? attempt({ password }) : attempt())}
            />
            <Button label="Cancel" variant="secondary" onPress={cancel} disabled={deleting} />
          </View>
        )}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
  },
  muted: {
    color: colors.textSecondary,
  },
});
```

### `nudj-expo/app.config.js`

```js
// Google Sign-In on iOS needs the iOS OAuth client's reversed ID as a URL
// scheme ("123-abc.apps.googleusercontent.com" -> "com.googleusercontent.apps.123-abc").
// The plugin requires it, so it is only added once the client ID is configured
// (see .env.development / .env.production); until then the Google button is hidden.
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
const googleIosUrlScheme = googleIosClientId
  ? `com.googleusercontent.apps.${googleIosClientId.replace(/\.apps\.googleusercontent\.com$/, '')}`
  : null;

/** @type {import('expo/config').ExpoConfig} */
const config = {
  name: "Nudj",
  slug: "nudj-expo",
  owner: "polo.revilo19",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon-ios-light.png",
  scheme: "nudjexpo",
  userInterfaceStyle: "automatic",
  ios: {
    icon: {
      light: "./assets/images/icon-ios-light.png",
      dark: "./assets/images/icon-ios-dark.png",
      tinted: "./assets/images/icon-ios-tinted.png",
    },
    bundleIdentifier: "com.polo.revilo19.nudjexpo",
    supportsTablet: false,
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#E6F4FE",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    package: "com.polo.revilo19.nudjexpo",
  },
  web: {
    output: "static",
    favicon: "./assets/images/favicon.png",
  },
  plugins: [
    "expo-router",
    [
      "expo-splash-screen",
      {
        backgroundColor: "#208AEF",
        image: "./assets/images/splash-icon.png",
        imageWidth: 76,
      },
    ],
    "expo-secure-store",
    "expo-apple-authentication",
    ...(googleIosUrlScheme
      ? [["@react-native-google-signin/google-signin", { iosUrlScheme: googleIosUrlScheme }]]
      : []),
  ],
  extra: {
    eas: {
      projectId: "135b2a61-b334-49cf-99c4-19caeafde05f",
    },
  },
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
};

module.exports = { expo: config };
```
