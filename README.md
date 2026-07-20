# Agent Bari — AI Catalog Agent for Grocery Retail

Agent Bari is an AI-powered SKU catalog creation tool for grocery retailers in the Gulf region (UAE/GCC). It reduces the time to create a marketplace-ready product listing from ~2 hours to 10–30 minutes.

Enter a barcode or product name. Bari researches the product, drafts the listing content, and generates product imagery — all for the operator's review before saving.

## What it does

- **Identifies** products via UPC lookup (Open Food Facts → Go-UPC fallback)
- **Enriches** with LLM web-search for Gulf-regional SKUs missed by public databases
- **Drafts** SEO-optimized listing content: title, bullet points, search tags, consumer tags
- **Generates** multiple product images per shot type (product-only, lifestyle, group) using Google Nano Banana 2
- **Renders** nutrition panels deterministically from real OFF data — never AI-generated
- **Exports** to CSV for marketplace ingestion

## Architecture

- **Frontend + backend:** Next.js (App Router, TypeScript, Tailwind) on Vercel
- **Database + storage:** Supabase Postgres + Storage
- **AI:** Google Gemini 3.5 Flash (text) + Nano Banana 2 (images) + Google Search grounding
- **Image fallback:** Google Programmable Search Engine

Human-in-the-loop at every step. Nothing saves without operator approval.

## Setup

```bash
git clone https://github.com/YOUR_USERNAME/grocery-listing-mvp.git
cd grocery-listing-mvp
npm install
cp .env.local.example .env.local
# Fill in your API keys in .env.local
npm run dev
```

You'll need:
- A [Supabase](https://supabase.com) project (free tier works)
- A [Gemini API](https://aistudio.google.com) key
- A [Go-UPC](https://go-upc.com) API key (optional)
- A [Google Programmable Search Engine](https://programmablesearchengine.google.com) (optional)

## Design decisions

- **Deterministic pipeline, not agentic.** Structured orchestration with LLM components. Easier to constrain, easier to verify.
- **Nutrition is never AI-generated.** Real OFF data rendered to a styled label PNG, or operator-uploaded. Wrong allergens cause real consumer harm.
- **Constrained generation + post-hoc validation.** Categories and tags from fixed vocabularies, validated in code, displayed in dropdowns.
- **One row per UPC.** Enforced at the database level.
- **URL verification.** Every URL from LLM or web search is HEAD-checked before storage.

## License

MIT
