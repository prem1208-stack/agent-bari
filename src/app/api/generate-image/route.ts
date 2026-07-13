import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { generateProductImage } from '@/lib/images/generateImage';
import { fetchImageAsBase64 } from '@/lib/images/fetchImageAsBase64';
import { uploadProductImage } from '@/lib/storage';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productId = body.product_id;
    console.log('[generate-image] received product_id:', productId, typeof productId);
    const userPrompt = String(body.prompt ?? '').trim();
    const shotType = String(body.shot_type ?? 'custom');
    if (!productId) {
      return NextResponse.json(
        { error: 'product_id is required (save the product first)' },
        { status: 400 }
      );
    }
    if (!userPrompt) {
      return NextResponse.json({ error: 'prompt is required' }, { status: 400 });
    }

    // Load product
    const { data: product, error: pErr } = await supabase
      .from('products')
      .select('id, product_name, brand, image_url')
      .eq('id', productId)
      .single();
      console.log('[generate-image] load result:', { found: !!product, pErr: pErr?.message });
      if (pErr || !product) {
      return NextResponse.json({ error: 'product_not_found' }, { status: 404 });
    }

    // Resolve the base image:
    //  - body.base_image_base64 (user-uploaded, sent from client), OR
    //  - the product's public image_url (fetch + encode), OR
    //  - null (text-to-image from scratch — lower quality, last resort)
    let baseImageBase64: string | null = body.base_image_base64 ?? null;
    let baseImageMime = body.base_image_mime ?? 'image/png';

    if (!baseImageBase64 && product.image_url) {
      const fetched = await fetchImageAsBase64(product.image_url);
      if (fetched) {
        baseImageBase64 = fetched.data;
        baseImageMime = fetched.mime;
      }
    }

    // Load prior chat history for multi-turn context
    const { data: history } = await supabase
      .from('image_chat_messages')
      .select('role, content, image_id')
      .eq('product_id', productId)
      .order('created_at', { ascending: true });

    // Build history turns. For prior model images, we fetch their stored
    // bytes back so the model has visual context. To keep payload sane,
    // only include the MOST RECENT prior generated image.
    const turns: any[] = [];
    let lastImageId: string | null = null;
    for (const m of history ?? []) {
      turns.push({ role: m.role === 'assistant' ? 'model' : 'user', text: m.content ?? undefined });
      if (m.image_id) lastImageId = m.image_id;
    }
    if (lastImageId) {
      const { data: img } = await supabase
        .from('product_images')
        .select('public_url')
        .eq('id', lastImageId)
        .single();
      if (img?.public_url) {
        const enc = await fetchImageAsBase64(img.public_url);
        if (enc) {
          turns.push({ role: 'model', imageBase64: enc.data });
        }
      }
    }

    // Generate
    const result = await generateProductImage({
      productName: product.product_name,
      brand: product.brand,
      baseImageBase64,
      baseImageMime,
      history: turns,
      userPrompt,
    });

    if (!result) {
      return NextResponse.json(
        { error: 'generation_failed', detail: 'Model returned no image, try rephrasing or retry' },
        { status: 502 }
      );
    }

    // Upload the new image to storage immediately
    const { path, publicUrl } = await uploadProductImage(
      productId,
      result.imageBase64,
      'generated'
    );

    // Record the image row
    const { data: imageRow, error: imgErr } = await supabase
      .from('product_images')
      .insert({
        product_id: productId,
        storage_path: path,
        public_url: publicUrl,
        prompt: userPrompt,
        source: 'generated',
        is_selected: false,
        is_hero: false,
        shot_type: shotType,
      })
      .select()
      .single();
    if (imgErr) throw imgErr;

    // Record chat turns (user instruction + model response)
    await supabase.from('image_chat_messages').insert([
      { product_id: productId, role: 'user', content: userPrompt },
      {
        product_id: productId,
        role: 'assistant',
        content: result.modelNote ?? 'Generated an image.',
        image_id: imageRow.id,
      },
    ]);

    return NextResponse.json({
      image: imageRow,
      model_note: result.modelNote,
    });
  } catch (err: any) {
    console.error('[generate-image] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}

export const maxDuration = 60;