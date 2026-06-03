# Real Time Chat — Frontend

React SPA built with Vite, Apollo Client, and Tailwind CSS. Communicates with User Service and Chat Service via GraphQL over HTTP and WebSocket.

## Tech Stack

| Concern        | Library                      |
| -------------- | ---------------------------- |
| UI framework   | React 19                     |
| Build tool     | Vite 6                       |
| GraphQL client | Apollo Client 3              |
| WebSocket      | graphql-ws 6                 |
| Routing        | react-router-dom 7           |
| Styling        | Tailwind CSS 4               |
| Language       | TypeScript 5.9 (strict mode) |

## Key Components

| Component             | Responsibility                                                              |
| --------------------- | --------------------------------------------------------------------------- |
| `AuthProvider`        | JWT storage in `sessionStorage`, expiry check, redirect guard               |
| `SubscriptionManager` | Opens a single `messageReceived` subscription at login covering all rooms   |
| `RoomList`            | Displays rooms the user is a member of                                      |
| `MessagePane`         | Loads 50 most recent messages on room select; appends live messages in order |
| `SendBar`             | Disabled during in-flight mutation; inline error display                     |
| `InviteDialog`        | Username/ID lookup + invite mutation                                        |
| `CreateRoomDialog`    | Room name input + createRoom mutation                                       |
| `ProfilePage`         | Bio and avatar update form                                                  |

## Scripts

```bash
npm run dev       # Start Vite dev server (hot reload)
npm run build     # TypeScript check + production build
npm run preview   # Preview production build locally
npm run lint      # ESLint
```

## Project Structure

```
src/
├── components/   # Reusable UI components
├── graphql/      # GraphQL queries, mutations, subscriptions
├── hooks/        # Custom React hooks
├── lib/          # Apollo Client setup, utilities
├── pages/        # Route-level page components
├── providers/    # Context providers (Auth, Subscription)
├── App.tsx       # Root component with routing
└── main.tsx      # Entry point
```

## Authentication

The JWT is stored exclusively in `sessionStorage`. Apollo Client attaches it as a `Bearer` token in the `Authorization` header via an auth link. If the token is absent or expired, the app redirects to the login page before rendering any authenticated view.

## Production Build

The Dockerfile produces a multi-stage build:

1. `node:22-alpine` — installs deps, runs `npm run build`
2. `nginx:alpine` — serves the static output with `nginx.conf` that reverse-proxies `/api/user` to User Service and `/api/chat` to Chat Service.
