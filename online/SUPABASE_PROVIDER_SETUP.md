# Hosted preview provider configuration

Realtime is deployed as dynasty-realtime. It verifies opaque app sessions, uses private Postgres LISTEN/NOTIFY, revalidates sessions and reconnects; generic invalidations carry no private message bodies. Mobile still refreshes from authorized REST endpoints and retains a polling fallback in screens. Presence counts are not exposed by the Edge variant.

Voice requires a dedicated LiveKit project and Edge secrets LIVEKIT_ENABLED=true, LIVEKIT_URL=wss://..., LIVEKIT_API_KEY, LIVEKIT_API_SECRET. Recovery email requires a dedicated verified sender MAIL_FROM plus RESEND_API_KEY or SMTP_URL. Use Supabase Dashboard Edge Function secrets; never put these values in source, logs, or APK. The health endpoint returns only configured booleans, not provider health. No unrelated Yiğit Operasyon domain is used. The scheduler runs voice reconciliation if configured. Failed reset delivery invalidates its specific token. Neither provider was provisioned/tested.

Android emulator smoke is on sports-dynasty/android-emulator-smoke. It targets the already built 0.6.0 native APK; this is not a physical phone test. Do not claim voice/audio, recovery email delivery, or production release until verified with configured providers and real devices.
