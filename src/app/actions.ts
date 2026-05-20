'use server'

import { supabase } from '@/lib/supabase'

export async function getOrCreateSupplier(name: string, url: string) {
  // Check if exists
  const { data: existing, error: fetchError } = await supabase
    .from('suppliers')
    .select('*')
    .eq('name', name)
    .single()
    
  if (existing) return { data: existing }

  // Create
  const { data, error } = await supabase
    .from('suppliers')
    .insert([{ name, url }])
    .select()
    .single()
    
  if (error) {
    console.error("Error adding supplier:", error)
    return { error: error.message }
  }
  return { data }
}

export async function getSuppliers() {
  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .order('created_at', { ascending: false })
    
  if (error) return { error: error.message }
  return { data }
}

export async function getProducts() {
  const { data, error } = await supabase
    .from('products')
    .select('*, suppliers(name)')
    .order('created_at', { ascending: false })
    
  if (error) return { error: error.message }
  return { data }
}

export async function updateProductStatus(id: string, status: 'approved' | 'rejected') {
  const { data, error } = await supabase
    .from('products')
    .update({ status })
    .eq('id', id)
    .select()
    .single()
    
  if (error) return { error: error.message }
  return { data }
}

import { scrapeAndExtractProduct } from '@/lib/extractor'

export async function runExtractionJob(supplierId: string, supplierName: string, productUrl: string) {
  try {
    const extracted = await scrapeAndExtractProduct(productUrl, supplierName);
    
    // Duplicate Detection Logic
    let isDuplicate = false;
    
    if (extracted.sku || extracted.name) {
      let query = supabase.from('products').select('id').eq('supplier_id', supplierId);
      
      // Basic match on SKU or Name
      if (extracted.sku && extracted.name) {
        query = query.or(`sku.eq."${extracted.sku}",name.eq."${extracted.name}"`);
      } else if (extracted.sku) {
        query = query.eq('sku', extracted.sku);
      } else if (extracted.name) {
        query = query.eq('name', extracted.name);
      }
      
      const { data: existing } = await query.limit(1);
        
      if (existing && existing.length > 0) {
        isDuplicate = true;
      }
    }
    
    // Save to DB
    const { data, error } = await supabase
      .from('products')
      .insert([{
        supplier_id: supplierId,
        supplier_url: productUrl,
        ...extracted,
        is_duplicate: isDuplicate,
        status: 'pending_review'
      }])
      .select()
      .single();
      
    if (error) throw error;
    
    return { data };
  } catch (err: any) {
    console.error("Extraction failed:", err);
    return { error: err.message || "An unknown error occurred" };
  }
}
