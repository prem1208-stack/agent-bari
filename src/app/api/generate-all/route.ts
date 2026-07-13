import { NextResponse } from 'next/server';
import { lookupUpc } from '@/lib/lookups';
import { enrichByName } from '@/lib/enrichment/enrichByName';
import { generateListing } from '@/lib/listing/generateListing';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const upc = body.upc ? String(body.upc).trim() : null;
    const productName = body.product_name ? String(body.product_name).trim() : null;

    if (!upc && !productName) {
      return NextResponse.json(
        { error: 'either upc or product_name is required' },
        { status: 400 }
      );
    }

    // ---- Phase 1: get product details ----
    let product: any = null;
    let source: string | null = null;
    let sourceUrls: string[] = [];
    let confidence: string | null = null;
    let needsManualName = false;

    if (upc) {
      if (!/^\d{8,14}$/.test(upc)) {
        return NextResponse.json({ error: 'upc must be 8-14 digits' }, { status: 400 });
      }

      const lookup = await lookupUpc(upc);

      if (lookup.found && lookup.product) {
        const db = lookup.product;
        // Enrich-on-hit (Day 4 behavior): fill derived fields via LLM
        let enriched = null;
        try {
          const e = await enrichByName(
            `${db.brand ?? ''} ${db.product_name ?? ''}`.trim()
          );
          enriched = e.product;
        } catch (err) {
          console.warn('[generate-all] enrich-on-hit failed', err);
        }

        product = {
          upc,
          product_name: db.product_name,
          brand: db.brand,
          category: db.category || enriched?.category || null,
          pack_size: db.pack_size || enriched?.pack_size || null,
          key_tags:
            db.key_tags && db.key_tags.length > 0
              ? db.key_tags
              : enriched?.key_tags ?? [],
          image_url: db.image_url || enriched?.image_url || null,
          target_audience: enriched?.target_audience ?? null,
          special_notes: enriched?.special_notes ?? null,
        };
        source = lookup.source;
        sourceUrls = lookup.source_url ? [lookup.source_url] : [];
        confidence = 'high';
      } else if (productName) {
        // UPC missed but user already gave a name (fallback path) → enrich by name
        const e = await enrichByName(productName);
        if (e.product) {
          product = { ...e.product, upc };
          source = 'llm';
          sourceUrls = e.source_urls;
          confidence = e.confidence;
        }
      } else {
        // UPC missed AND no name → ask the user for one
        needsManualName = true;
      }
    } else if (productName) {
      const e = await enrichByName(productName);
      if (e.product) {
        product = e.product;
        source = 'llm';
        sourceUrls = e.source_urls;
        confidence = e.confidence;
      }
    }

    if (needsManualName) {
      return NextResponse.json({
        needs_manual_name: true,
        product: null,
        listing: null,
      });
    }

    if (!product) {
      // Enrichment found nothing — return empty product shell for manual fill
      return NextResponse.json({
        needs_manual_name: false,
        found: false,
        source: null,
        source_urls: [],
        confidence: 'low',
        product: {
          upc: upc ?? '',
          product_name: productName ?? '',
          brand: null, category: null, pack_size: null,
          key_tags: [], target_audience: null, special_notes: null,
          image_url: null,
        },
        listing: null,
      });
    }

    // ---- Phase 2: generate listing from the product details ----
    let listing = null;
    try {
      listing = await generateListing({
        product_name: product.product_name,
        brand: product.brand,
        category: product.category,
        pack_size: product.pack_size,
        key_tags: product.key_tags ?? [],
        target_audience: product.target_audience,
        special_notes: product.special_notes,
      });
    } catch (err) {
      console.warn('[generate-all] listing generation failed', err);
    }

    return NextResponse.json({
      needs_manual_name: false,
      found: true,
      source,
      source_urls: sourceUrls,
      confidence,
      product,
      listing,  // may be null if generation failed — client can regenerate
    });
  } catch (err: any) {
    console.error('[generate-all] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}

export const maxDuration = 60;  // two LLM calls chained — give it room