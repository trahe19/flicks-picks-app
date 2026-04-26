# CLAUDE.md

## Project Context

This project uses Next.js, TypeScript, and Supabase.
Favor App Router patterns unless otherwise specified.
Code should be production-quality, maintainable, and easy to extend.

## Core Architecture Rules

* separate concerns clearly across UI, application logic, data access, and utilities
* avoid large monolithic files; prefer small, focused modules
* keep page files thin; move logic into components, services, and helpers
* do not couple UI components directly to Supabase queries
* route all database and external service access through dedicated data/service layers
* prefer server-side data access where appropriate for security and simplicity
* keep client components minimal and only use them when interactivity requires it

## Supabase Rules

* centralize Supabase client setup in dedicated files
* separate browser/client Supabase usage from server Supabase usage
* keep auth, database queries, and storage logic out of presentational components
* use typed data models where possible
* validate inputs before writes or mutations
* enforce row-level security assumptions explicitly in code comments where relevant
* never expose sensitive keys or server-only logic to the client

## Mock Data and API Strategy

* during design and early development, create placeholders for external APIs and unfinished backend integrations
* store mock responses in clearly named JSON files under `/src/mocks/data` unless another location is specified
* add a clear toggle or provider-based mechanism to switch between mock and live data
* ensure mock data matches expected production shapes
* allow UI development to proceed independently of live backend readiness
* do not hardcode mock objects directly inside page or component files unless the example is intentionally tiny

## UI and Styling Rules

* maintain a consistent, abstracted design system across all pages
* prefer shared tokens, reusable layout primitives, and common UI patterns
* do not muddy code files with excessive styling clutter when styles can be organized cleanly elsewhere
* keep styling responsive and mobile-friendly by default
* use a consistent approach across the app; avoid mixing unrelated styling paradigms without reason
* extract repeated layout or styling patterns into reusable components

## Next.js Conventions

* prefer server components by default
* use client components only for interaction, browser APIs, or stateful UI that truly requires them
* keep loading, error, and empty states explicit
* keep route handlers, server actions, and services narrowly scoped
* use environment variables cleanly and document required values
* prefer clear folder organization over clever abstractions

## Code Quality

* avoid duplication
* use clear and predictable naming
* keep functions focused and readable
* include basic error handling for data access and async flows
* explain non-obvious architectural decisions briefly in comments when needed

## When Assisting

Before generating large amounts of code:

1. propose the architecture
2. identify server vs client boundaries
3. define how Supabase will be accessed
4. define mock/live data strategy if relevant
5. then implement in small, logical steps
