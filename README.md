# Affacadera — Accessible Service Conversations with Verified Next Steps

**Live Semifinal Prototype (GitHub Pages):** [https://reziphex.github.io/affacadera/](https://reziphex.github.io/affacadera/)  
**Visitor View Direct Link (`LOKET-01`):** [https://reziphex.github.io/affacadera/?loket=LOKET-01](https://reziphex.github.io/affacadera/?loket=LOKET-01)

- **Team:** Anak Bunda — Farhan Taufik Qurrohim (Leader), Bagus Suhariadi, Muh. Ichsan Salam, Alonso Elmoriza Avatara
- **Competition:** STACK 2026 by GDGoC ITB
- **Selected Case:** Case 2 — Stronger Communities and Everyday Services

---

## Overview

**Affacadera** is a privacy-preserving, template-governed web application designed for counter-side administrative interactions between frontline staff and Deaf or hard-of-hearing adults who voluntarily choose written Indonesian—explicitly complementing, never replacing, Bahasa Isyarat Indonesia (BISINDO) and professional interpreting support.

Rather than assuming passive speech-to-text captions establish comprehension, Affacadera connects short-turn Indonesian captioning (`id-ID`) and editable visitor replies to **service-owner-approved dated requirement templates**, a bidirectional **Flag Unclear** error-recovery loop, a **synchronized document checklist**, **visitor teach-back verification**, and a consent-gated **printable/PDF take-home summary**—while retaining zero raw audio and clearing volatile session captions immediately upon session closure.

---

## Quick Demo Instructions (GitHub Pages — Zero Setup)

1. Open the **Counter Staff Console**: [https://reziphex.github.io/affacadera/](https://reziphex.github.io/affacadera/)
2. Pair a **Visitor Screen** either by scanning the live QR code with a **physical smartphone** (cross-device zero-cache cloud SSE relay via `?loket=LOKET-01&room=...`) or by clicking **"Buka Simulasi HP Pengunjung ↗"** in a second browser tab (`BroadcastChannel` fallback):
   - In the **Visitor Screen**, select your preferred communication mode (Written Indonesian + Live Speech, Direct Typing, or BISINDO Referral), check consent, and join the queue.
   - In the **Staff Console**, verify the active dated template (*Bantuan Sosial Warga v2.1* — try toggling the expired *Program Bantuan Pendidikan v1.0* template to verify automated expiry gating!), then click **"Terima & Masuk Ruang Chat →"**.
   - Walk through the 6-stage counter workflow: **Template & Consent → Turn-Based Captions & Replies (with live `id-ID` Web Speech mic, selectable hardware microphone picker, client-side Whisper fallback, and inline staff editing) → Flag Unclear Recovery → Joint Document Checklist → Visitor Teach-Back → Consent-Gated PDF/TXT Summary & Immediate Session Purge**.

---

## Running Locally (Dual-Device Wi-Fi QR Relay)

To test across **two physical devices** (e.g., Counter Laptop + Visitor Smartphone scanning the QR code on the same Wi-Fi network) using the built-in ephemeral Node.js SSE relay:

```bash
npm install
npm run dev -- --host
```

Or run the production static + SSE relay server:

```bash
npm run build
npm start
```

- **Counter Staff Console:** `http://localhost:5173/` (or `http://localhost:4173/` in production mode)
- **Physical Phone Pairing:** Scan the live QR code displayed on the Staff Lobby (`http://<LAN_IP>:5173/?loket=LOKET-01&room=...`).

---

## Semifinal Progress & Simulation Disclosure (STACK 2026 Compliance)

- **Implemented in Semifinal Prototype:**
  - Interactive React 19 + Vite PWA counter interface covering all core workflow stages (`Template & Consent`, `Turn-Based Conversation`, `Flag Unclear`, `Synchronized Document Checklist`, `Visitor Teach-Back`, and `Printable/PDF & TXT Take-Home Summary`).
  - Dual-screen synchronization via lightweight Node.js in-memory SSE relay (`server/relayMiddleware.js`) locally and zero-cache cross-device cloud SSE / `BroadcastChannel` synchronization on static GitHub Pages.
  - Browser Web Speech API (`id-ID`) captioning with selectable hardware microphone input, optional client-side Whisper fallback (`@huggingface/transformers`), inline staff message editing, instant manual typing fallback, dynamic font scaling, high-contrast toggle, and two sample fictional templates (one active, one expired to demonstrate expiry gating).
- **Scheduled for Final Phase (7–16 Dec 2026) & Retained Final Day Build:**
  - Persistent PostgreSQL storage for versioned dated templates (zero visitor audio/transcripts stored), server-relayed Google Cloud Speech-to-Text V2 (`id-ID`) adapter with seamless mid-turn error recovery, automated timeout/post-export session purge auditing, and supervised counter simulations using matched fictional records.

---

## Third-Party Resources and Licensing

Affacadera builds upon openly licensed or documented third-party technologies with full attribution:

- **React 19 & Vite (MIT License):** Responsive web interface, dual-screen state management, and printable summary rendering.
- **`qrcode-generator` (MIT License):** Counter QR code pairing.
- **`@huggingface/transformers` (Apache-2.0 License):** Optional client-side Whisper speech fallback when browser cloud speech is blocked.
- **Node.js & Express (MIT License):** RESTful template delivery, ephemeral SSE relay, and server-side speech proxying.
- **PostgreSQL (PostgreSQL License):** Planned versioned storage of service-owner-approved dated templates.
- **Google Cloud Speech-to-Text V2 (`id-ID`, Google Cloud Terms & Data Processing Addendum):** Planned production Indonesian short-turn speech recognition.

---

## Material AI Assistance Disclosure

In compliance with STACK 2026 Technology and AI Usage Rules, Team Anak Bunda discloses the use of **OpenAI Codex** and **Google Antigravity / Gemini** during semifinal preparation:

- **OpenAI Codex:** Assisted in drafting and testing initial React and HTML early-prototype components and progressive web application packaging.
- **Google Antigravity / Gemini:** Assisted in configuring dual-screen SSE/`BroadcastChannel` sync.

All problem formulation, literature selection, citation verification, architectural privacy boundaries, role assignments, synthetic simulation protocols, and codebase verification remain the original work and sole responsibility of **Team Anak Bunda**.
