# Coding Challenge: Scalable Real-Time Chat

Build a **real-time chat** system with two backend services and one frontend. The system should support **multiple instances**, run locally with **Docker**, and demonstrate your ability to design and implement scalable systems.

## Requirements

### Services

- **User Service** → manage users (create, get info).
- **Chat Service** → manage chats and messages, deliver messages in real time, store history.
- Both should support running 2+ instances.

### Frontend

- React UI to interact with both services.
- Show chat history, allow sending/receiving messages in real time.


### Core Functionality

- Users can join chats by invitations, send messages, and see new messages live.
- Messages must appear in the right order.
- Should work correctly when multiple backend instances are running.

### Tech Stack

- TypeScript, NestJS, GraphQL, PostgreSQL.
- React, GraphQL (frontend).
- Docker / docker-compose (easy local startup).

## Quality & Testing

- Recommended: unit tests, integration tests, end-to-end tests.
- At minimum: show one tested end-to-end flow (e.g., sending and receiving a message).

## Deliverables

- Git mono repo with backend and frontend code.
- Docker setup (`docker-compose.yml`) to start the whole system locally with multipleinstances.
- README:
    - How to run the system.
    - Architecture and design choices.
    - Testing approach.
    - (Optional) any trade-offs or limitations.

## Notes

- Feel free to make additional design decisions.
- Optimize where possible.
- AI usage is welcome and supported:
    - Please add a short comment in the code where AI-generated code was used.
    - Be ready to explain the architectural or technical decisions behind that code.