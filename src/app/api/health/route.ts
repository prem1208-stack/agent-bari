import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export async function GET() {
  // Test DB
  const { data, error } = await supabase.from('products').select('id').limit(1);
  
  // Test Gemini key present
  const geminiOk = !!process.env.GEMINI_API_KEY;
  
  // Test Go-UPC key present
  const goUpcOk = !!process.env.GO_UPC_API_KEY;
  
  return NextResponse.json({
    supabase: error ? `ERROR: ${error.message}` : 'OK',
    productCount: data?.length ?? 0,
    gemini: geminiOk ? 'OK' : 'MISSING',
    goUpc: goUpcOk ? 'OK' : 'MISSING',
  });
}