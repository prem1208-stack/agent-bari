import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Build payload — only fields present in the request (partial-update safe)
    const payload: any = {};
    if (body.upc !== undefined) payload.upc = body.upc || null;
    if (body.product_name !== undefined)
      payload.product_name = String(body.product_name ?? '').trim();
    if (body.brand !== undefined) payload.brand = body.brand || null;
    if (body.category !== undefined) payload.category = body.category || null;
    if (body.pack_size !== undefined) payload.pack_size = body.pack_size || null;
    if (body.key_tags !== undefined)
      payload.key_tags = Array.isArray(body.key_tags) ? body.key_tags : [];
    if (body.target_audience !== undefined)
      payload.target_audience = body.target_audience || null;
    if (body.special_notes !== undefined)
      payload.special_notes = body.special_notes || null;
    if (body.data_source !== undefined)
      payload.data_source = body.data_source || 'manual';
    if (body.source_url !== undefined)
      payload.source_url = body.source_url || null;
    if (body.image_url !== undefined) payload.image_url = body.image_url || null;
    // Listing fields + status logic
    const hasListing =
      body.listing_title !== undefined &&
      String(body.listing_title).trim() !== '';

    if (hasListing) {
      payload.listing_title = String(body.listing_title).trim();
      payload.bullet_points = body.bullet_points ?? [];
      payload.search_tags = body.search_tags ?? [];
      payload.consumer_tag_1 = body.consumer_tag_1 ?? '';
      payload.consumer_tag_2 = body.consumer_tag_2 ?? '';
      payload.status = 'final';            // listing saved → final
    }

    // Determine if this is a create or update
    const upc = payload.upc ? String(payload.upc).trim() : null;

    // Resolve target row: explicit id wins, else look up by UPC
    let existingId: string | null = body.id ?? null;
    if (!existingId && upc) {
      const { data: existing } = await supabase
        .from('products')
        .select('id, status')
        .eq('upc', upc)
        .maybeSingle();
      if (existing) existingId = existing.id;
    }

    const isCreate = !existingId;

    // Required-field validation — only on create
    if (isCreate) {
      const required: Record<string, string> = {
        upc: payload.upc,
        product_name: payload.product_name,
        brand: payload.brand,
        category: payload.category,
        pack_size: payload.pack_size,
      };
      const missing = Object.entries(required)
        .filter(([_, v]) => !v || String(v).trim() === '')
        .map(([k]) => k);
      if (missing.length > 0) {
        return NextResponse.json(
          { error: 'missing_required_fields', fields: missing },
          { status: 400 }
        );
      }
      if (!/^\d{8,14}$/.test(String(payload.upc).trim())) {
        return NextResponse.json(
          { error: 'upc must be 8-14 digits' },
          { status: 400 }
        );
      }
    }

    // Status when no listing present:
    //  - create without listing → 'draft'
    //  - update without listing → leave status untouched (preserve 'final' etc.)
    if (!hasListing && isCreate) {
      payload.status = 'draft';
    }

    if (isCreate) {
      const { data, error } = await supabase
        .from('products')
        .insert(payload)
        .select()
        .single();
      if (error) {
        // Unique violation = race condition, another insert beat us. Retry as update.
        if (error.code === '23505' && upc) {
          const { data: row } = await supabase
            .from('products').select('id').eq('upc', upc).single();
          if (row) {
            const { data: upd, error: uErr } = await supabase
              .from('products').update(payload).eq('id', row.id).select().single();
            if (uErr) throw uErr;
            return NextResponse.json({ product: upd, action: 'updated' });
          }
        }
        throw error;
      }
      return NextResponse.json({ product: data, action: 'created' });
    } else {
      const { data, error } = await supabase
        .from('products')
        .update(payload)
        .eq('id', existingId)
        .select()
        .single();
      if (error) throw error;
      return NextResponse.json({ product: data, action: 'updated' });
    }
  } catch (err: any) {
    console.error('[save-product] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}