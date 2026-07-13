import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { uploadProductImage } from '@/lib/storage';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;
    const base64 = body.image_base64;

    if (!productId || !base64) {
      return NextResponse.json(
        { error: 'product_id and image_base64 are required' },
        { status: 400 }
      );
    }

    const { path, publicUrl } = await uploadProductImage(productId, base64, 'uploaded');

    const { data: imageRow, error } = await supabase
      .from('product_images')
      .insert({
        product_id: productId,
        storage_path: path,
        public_url: publicUrl,
        prompt: null,
        source: 'uploaded',
        is_selected: false,
        is_hero: false,
      })
      .select()
      .single();
    if (error) throw error;

    return NextResponse.json({ image: imageRow });
  } catch (err: any) {
    console.error('[upload-base-image] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}