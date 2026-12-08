# Infrastructure Log — TripSplit

All infrastructure setup steps are logged here (without secrets).

- **Workspace initialized**: `c:\Users\amang\OneDrive\Desktop\PromptWars\tripsplit`
- **GitHub CLI**: Verified authenticated as `Aman-Goswami2510`.
- **GitHub Repo**: Created public repository `https://github.com/Aman-Goswami2510/tripsplit` and pushed initial commit.
- **Supabase**: Created project `tripsplit` (ref `uqfjmqcrwzwjmkssqwoh`) in `ap-south-1` (Mumbai), status `Healthy`. Enabled Anonymous sign-ins.
- **Gemini API Key**: Skipped onboarding prompt; `/api/suggest` uses built-in static fallback.
- **Supabase Migrations**: Linked CLI and pushed `202612080001_schema.sql`, `202612080002_rpcs.sql`, and `202612080003_grants.sql` to production (`uqfjmqcrwzwjmkssqwoh`).
- **Vercel Production**: Linked project `tripsplit`, configured environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_SITE_URL`) across production/preview/development, and deployed to `https://tripsplit-xi-seven.vercel.app`.
- **Supabase Auth URL Config**: Updated `site_url` to `https://tripsplit-xi-seven.vercel.app` and `uri_allow_list` to `http://localhost:3000/**,https://tripsplit-xi-seven.vercel.app/**`.
