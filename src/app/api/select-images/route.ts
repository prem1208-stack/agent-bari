import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;
    const selectedIds: string[] = body.selected_ids ?? [];
    const heroId: string | null = body.hero_id ?? null;

    if (!productId) {
      return NextResponse.json({ error: 'product_id is required' }, { status: 400 });
    }

    // Reset all images for this product, then set the selected ones
    await supabase
      .from('product_images')
      .update({ is_selected: false, is_hero: false })
      .eq('product_id', productId);

    if (selectedIds.length > 0) {
      await supabase
        .from('product_images')
        .update({ is_selected: true })
        .in('id', selectedIds);
    }
    if (heroId) {
      await supabase
        .from('product_images')
        .update({ is_hero: true, is_selected: true })
        .eq('id', heroId);
    }

    const { data } = await supabase
      .from('product_images')
      .select('*')
      .eq('product_id', productId)
      .order('created_at', { ascending: true });

    return NextResponse.json({ images: data });
  } catch (err: any) {
    console.error('[select-images] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}