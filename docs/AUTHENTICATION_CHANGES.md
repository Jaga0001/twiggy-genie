# Workspace Authentication Changes

## Implementation

- `/` reads the existing HTTP-only `twiggy_session` cookie on the server and validates it against FastAPI with the authenticated profile endpoint before rendering `AppShell`.
- Missing cookies redirect to `/sign-in`. Backend `401` responses redirect to `/sign-in?expired=1`. Backend outages render a public recovery message without rendering the workspace.
- The validated profile is passed into the client shell so the first workspace render is authenticated. API requests continue to use the same-origin proxy and backend JWT checks.
- `/profile` keeps its existing server-side guard. The workspace and profile screen revalidate sessions after browser back/forward cache restores; invalid sessions clear account-scoped session storage and redirect to sign-in.
- Both sign-out controls use the existing logout proxy, clear `twiggy-chat` and `twiggy-login-draft`, and replace the current page with `/sign-in`.
- Removed workspace guest states and navigation. `/sign-in` and `/register` remain public, and new registrations still go to `/profile?setup=1`.

## Verification

- Frontend lint, TypeScript typecheck, and production build passed.
- Source review confirmed the root route validates through FastAPI rather than trusting cookie presence alone, and the existing authenticated API proxy remains in place.
- Local unauthenticated HTTP checks returned `307 /sign-in` for `/`, and `200` for `/sign-in` and `/register`.
- Direct URL, browser back, registration, login, expiry, and cross-user browser scenarios were not run interactively because the local browser access host and Docker engine were unavailable in this session.

## Limitations

- If FastAPI is unavailable during a server render, `/` shows a retry message and does not render protected content. It does not redirect to sign-in, avoiding an outage redirect loop.
- A valid server-side profile check can expire immediately afterward; client API `401` responses clear local account state and navigate to sign-in.
