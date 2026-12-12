# Product

<!-- impeccable:product-schema 1 -->

> Inferred from docs/01–07 and the conversation on 2026-12-10; not confirmed in a separate interview because the user asked to continue without further questions. Items marked (assumed) are open.

## Platform

web

(The shell UI is HTML/CSS/TS rendered inside Electron on Windows; it is not a native-platform design language.)

## Stack

Electron `WebContentsView` shell with a vanilla HTML/CSS/TS interface and CSS custom properties. No UI framework (decided in docs/04, reversible).

## Users

Leonard "Leo" Suhr, a developer who currently uses Zen Browser daily on Windows 11 and finds it overloaded. Later possibly other privacy-minded people (assumed; the project is open source). Job: browse the web all day with as little interface, background load and distraction as possible, keep Bitwarden working, and tune every visible detail himself.

## Product Purpose

A small, quiet, fast, fully customizable browser for Windows with a minimal interface, sleeping tabs and no telemetry. Success: Leo uses it as his only daily browser for two weeks and does not switch back (docs/05).

## Positioning

Search's calm minimalism (one field, tabs, page) plus a deliberately open customization layer that Search refuses ("Settings stays short") and that Zen only partly offers, on Chromium so Chrome extensions such as Bitwarden work.

## Capabilities and Constraints

- Windows only for now. Chrome extensions required (Bitwarden mandatory).
- Anything nonessential is a mod or setting, not a built-in feature (anti-goals in docs/04).
- Every colour is a role-based token with a light/dark pair; all UI surfaces must be reachable by user CSS via stable `data-*` hooks.
- No telemetry; no request until Return in the address field.
- Sync server and Docker are out of scope for this agent (frontend-only rule); only the client UI is designed.

## Brand Commitments

- Design language follows gustaff.dev: tokens in docs/03-designsprache.md (warm neutral light/dark, orange `#E8651A` accent, pill shapes, spring easing, Inter).
- Voice: short, direct, self-deprecating in empty states; serious and exact in errors and security warnings.
- Colour and wording have fixed meanings: accent moving = loading (downloads too), accent steady = on/active, ink = selected, red = error. New UI follows docs/25-farb-und-sprachregeln.md.
- Working title "Gusearch"; the name and icon "Search" belong to Office Commun and must not be reused.
