import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generateListing } from '@/lib/listing/generateListing';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;

    if (!productId) {
      return NextResponse.json(
        { error: 'product_id is required' },
        { status: 400 }
      );
    }

    // Load the product
    const { data: product, error: loadErr } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .single();

    if (loadErr || !product) {
      return NextResponse.json({ error: 'product_not_found' }, { status: 404 });
    }

    // Generate listing content
    const listing = await generateListing({
      product_name: product.product_name,
      brand: product.brand,
      category: product.category,
      pack_size: product.pack_size,
      key_tags: product.key_tags ?? [],
      target_audience: product.target_audience,
      special_notes: product.special_notes,
    });

    if (!listing) {
      return NextResponse.json(
        { error: 'generation_failed', detail: 'Model unavailable, please retry' },
        { status: 502 }
      );
    }

    // Persist to the product row
    const { data: updated, error: saveErr } = await supabase
      .from('products')
      .update({
        listing_title: listing.listing_title,
        bullet_points: listing.bullet_points,
        search_tags: listing.search_tags,
        consumer_tag_1: listing.consumer_tag_1,
        consumer_tag_2: listing.consumer_tag_2,
        status: 'content_done',
      })
      .eq('id', productId)
      .select()
      .single();

    if (saveErr) throw saveErr;

    return NextResponse.json({ listing, product: updated });
  } catch (err: any) {
    console.error('[generate-listing] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}

export const maxDuration = 30;