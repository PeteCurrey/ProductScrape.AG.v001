import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

// This endpoint is meant to be called by a cron job (e.g., Vercel Cron)
// See vercel.json for configuration
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  // Secure the endpoint: in production you would verify a CRON_SECRET
  if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    // 1. Fetch suppliers that have a schedule enabled
    const { data: suppliers, error } = await supabase
      .from('suppliers')
      .select('*')
      .neq('scan_schedule', 'none');

    if (error) throw error;

    // 2. Here you would trigger an asynchronous background job for each supplier.
    // Since scraping an entire site can take hours, you should submit a crawl job 
    // to Firecrawl via its async API, rather than awaiting it here.
    
    console.log(`Cron triggered: Found ${suppliers?.length || 0} suppliers scheduled for scanning.`);

    for (const supplier of suppliers || []) {
      console.log(`[Scheduler] Would trigger async scrape for: ${supplier.name} (${supplier.url})`);
      // Update last_scanned_at
      await supabase
        .from('suppliers')
        .update({ last_scanned_at: new Date().toISOString() })
        .eq('id', supplier.id);
    }

    return NextResponse.json({ success: true, processed: suppliers?.length || 0 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
