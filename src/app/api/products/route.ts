import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
  try {
    const { data, error } = await supabase
      .from('products')
      .select('id, upc, product_name, brand, category, status, updated_at')
      .order('updated_at', { ascending: false })
      .limit(100);

    if (error) throw error;
    return NextResponse.json({ products: data });
  } catch (err: any) {
    console.error('[products list] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}