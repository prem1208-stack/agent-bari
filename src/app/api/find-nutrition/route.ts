import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { fetchNutrition } from '@/lib/nutrition/fetchNutrition';
import { renderNutritionImage } from '@/lib/nutrition/renderNutritionImage';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;
    if (!productId) {
      return NextResponse.json({ error: 'product_id is required' }, { status: 400 });
    }

    const { data: product, error } = await supabase
      .from('products')
      .select('id, upc, product_name')
      .eq('id', productId)
      .single();
    if (error || !product) {
      return NextResponse.json({ error: 'product_not_found', detail: error?.message }, { status: 404 });
    }
    if (!product.upc) {
      return NextResponse.json({ status: 'no_upc' });
    }

    const result = await fetchNutrition(product.upc);
    if (result.kind === 'none') {
      return NextResponse.json({ status: 'not_found' });
    }
    if (result.kind === 'photo') {
      return NextResponse.json({
        status: 'found',
        origin: 'off_photo',
        preview_url: result.imageUrl,
      });
    }
    // kind === 'data' → render, return as data URI (NOT stored yet)
    const b64 = await renderNutritionImage(result.productName, result.data);
    return NextResponse.json({
      status: 'found',
      origin: 'off_rendered',
      preview_data_uri: `data:image/png;base64,${b64}`,
      allergens: result.data.allergens ?? null,
    });
  } catch (err: any) {
    console.error('[find-nutrition] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}

export const maxDuration = 30;