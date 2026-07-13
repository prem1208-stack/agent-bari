import { NextResponse } from 'next/server';
import { enrichByName } from '@/lib/enrichment/enrichByName';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const productName = String(body.product_name ?? '').trim();

    if (!productName) {
      return NextResponse.json(
        { error: 'product_name is required' },
        { status: 400 }
      );
    }

    if (productName.length < 3 || productName.length > 200) {
      return NextResponse.json(
        { error: 'product_name must be 3-200 characters' },
        { status: 400 }
      );
    }

    const result = await enrichByName(productName);
    return NextResponse.json(result);
  } catch (err: any) {
    console.error('[enrich-by-name] error', err);
    return NextResponse.json(
      { error: 'internal_error', detail: err?.message ?? 'unknown' },
      { status: 500 }
    );
  }
}

export const maxDuration = 30;