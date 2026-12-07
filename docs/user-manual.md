# WhatsApp CRM (by CosmoShift) — User & Administrator Manual

Welcome to **WhatsApp CRM**, the WhatsApp Business CRM platform by **CosmoShift**.

---

## 1. Roles & Access Model

### CosmoShift Platform Admin (`/admin`)
Operated by **CosmoShift** administrators:
- Creates and manages client **Workspaces** (`Active` / `Suspended`, seat caps, default currency).
- Provisions **User Credentials** (Owner, Admin, Agent, Viewer) directly and issues temporary passwords.
- Resets user passwords and enforces first-login password changes.
- Public `/signup` and self-service workspace invites are disabled by default (`ENABLE_PUBLIC_SIGNUP=false`) — **only CosmoShift creates and issues accounts**.

### Workspace Roles (Per Client Organization)
| Capability | Owner | Admin | Agent | Viewer |
| --- | :---: | :---: | :---: | :---: |
| View Dashboard, Inbox, Contacts, Pipelines, Broadcasts, Flows | Yes | Yes | Yes | Yes |
| Send WhatsApp messages, notes, tags, deals, broadcasts, automations | Yes | Yes | Yes | No (Read-only) |
| Configure WhatsApp Cloud API, Templates, Tags, Custom Fields, AI Agent | Yes | Yes | No | No |
| Manage existing team member roles, API Keys, Outbound Webhooks | Yes | Yes | No | No |

---

## 2. CosmoShift Admin Guide (`/admin`)

1. Sign in at `/login` with a CosmoShift Platform Admin account.
2. Open **CosmoShift Admin** in the bottom of the left sidebar (`/admin`).
3. **Create a Client Workspace:**
   - Click **New Workspace**, enter the **Workspace Name**, **Owner Name**, **Owner Email**, optional **Max Seats**, **Default Currency**, and an optional **Temporary Password** (or leave blank to auto-generate a strong password).
   - Toggle **Require password change on first login** if desired.
   - Click **Create & Issue Credentials** and copy the one-time credential card to send to your client.
4. **Add Users to an Existing Workspace:**
   - Click **Provision User**, select the target **Workspace**, enter **Full Name**, **Email**, and **Role** (`Admin`, `Agent`, or `Viewer`), and click **Create User**.
5. **Reset Passwords / Suspend Workspaces:**
   - Use **Reset Password** on any user in **Users & Credentials** to issue a new temporary password.
   - Use **Suspend / Activate** on any workspace in **Workspaces** to immediately block or restore access.

---

## 3. Client User Onboarding

1. Open `/login` and sign in with the email and temporary password issued by CosmoShift.
2. If prompted, set your new password (minimum 8 characters) to unlock the dashboard.
3. **Connect Your WhatsApp Business Number** (**Settings → WhatsApp**):
   - Each workspace connects its **own** Meta Cloud API credentials:
     - **Phone Number ID**, **WABA ID**, **System User Access Token**, **Verify Token**, and **6-digit PIN**.
   - Configure Meta's Webhook Callback URL (`https://<your-domain>/api/whatsapp/webhook`) and subscribe to `messages`.
   - Click **Verify with Meta** to confirm registration and app subscription.

---

## 4. Module Guide

- **Dashboard (`/dashboard`):** Live SLA reply queue, message volume, pipeline value, campaign summary, WhatsApp health chip, and auto-refreshing activity feed.
- **Shared Inbox (`/inbox`):** Real-time multi-agent inbox with assignment, open/pending/closed status, 24-hour Meta session countdown, template picker, quick replies, Ogg/Opus voice notes, media uploads, reactions, swipe-replies, and AI draft/takeover controls.
- **Contacts (`/contacts`):** E.164 & WhatsApp BSUID deduplicated directory, tags, custom fields, internal notes, and CSV import.
- **Pipelines (`/pipelines`):** Drag-and-drop Kanban deal boards with multi-currency tracking and won/lost analytics.
- **Templates & Broadcasts (`/settings?tab=templates`, `/broadcasts`):** Submit/sync Meta templates, filter audiences, personalize variables, send immediately or schedule for later (`/api/whatsapp/broadcast/cron`), and resume stalled sends.
- **Automations (`/automations`):** Trigger-based workflows (`new_message_received`, `first_inbound_message`, `keyword_match`, `interactive_reply`, `tag_added`, `time_based`) with branches, waits, round-robin assignment, CRM actions, and webhooks (`/api/automations/cron`).
- **Visual Flows (`/flows`):** Drag-and-drop interactive bot builder with buttons, lists, media, validated input capture (`email`, `phone`, `regex`), conditional routing, manual flow trigger API (`/api/flows/[id]/trigger`), and human handoff (`/api/flows/cron`).
- **AI Agents (`/agents`):** Bring-your-own-key assistant (OpenAI, Anthropic, or OpenAI-compatible such as Ollama/vLLM) with Knowledge Base (full-text + optional `pgvector`), Playground, Usage analytics, in-inbox drafts, and auto-reply bot.
- **API Keys & Outbound Webhooks (`/settings?tab=api`):** Create scoped `cshift_live_...` API keys for `/api/v1/*` and register signed `X-CosmoShift-Signature` outbound webhooks.
