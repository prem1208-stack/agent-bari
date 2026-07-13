import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { uploadProductImage } from '@/lib/storage';

const BUCKET = 'product-images';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;
    const origin = body.origin; // 'off_photo' | 'off_rendered'
    if (!productId || !origin) {
      return NextResponse.json({ error: 'product_id and origin required' }, { status: 400 });
    }

    // Resolve image bytes
    let base64: string;
    if (origin === 'off_photo') {
      if (!body.image_url) throw new Error('image_url required for off_photo');
      const r = await fetch(body.image_url, { signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error('could not fetch OFF photo');
      base64 = Buffer.from(await r.arrayBuffer()).toString('base64');
    } else {
      base64 = String(body.image_base64 ?? '').replace(/^data:image\/png;base64,/, '');
      if (!base64) throw new Error('missing rendered image data');
    }

    // Replace prior AUTO-sourced nutrition only (never touch user uploads)
    const { data: priorAuto } = await supabase
      .from('product_images')
      .select('id, storage_path')
      .eq('product_id', productId)
      .eq('shot_type', 'nutrition')
      .in('source', ['off', 'off_rendered']);

    if (priorAuto && priorAuto.length > 0) {
      const paths = priorAuto.map(r => r.storage_path).filter(Boolean);
      if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
      await supabase
        .from('product_images')
        .delete()
        .in('id', priorAuto.map(r => r.id));
    }

    // Store the new one
    const { path, publicUrl } = await uploadProductImage(productId, base64, 'uploaded');
    const { data: row, error } = await supabase
      .from('product_images')
      .insert({
        product_id: productId,
        storage_path: path,
        public_url: publicUrl,
        prompt: null,
        shot_type: 'nutrition',
        source: origin === 'off_photo' ? 'off' : 'off_rendered',
        is_selected: true,   // auto-selected; user can deselect
        is_hero: false,
      })
      .select()
      .single();
    if (error) throw error;

    return NextResponse.json({ image: row });
  } catch (err: any) {
    console.error('[nutrition-confirm] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}