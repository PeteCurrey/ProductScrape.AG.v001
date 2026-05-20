const { createClient } = require('@supabase/supabase-js');
const supabaseUrl = 'https://rswadrtxtbidaxzzrucb.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJzd2FkcnR4dGJpZGF4enpydWNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyODg5OTMsImV4cCI6MjA5NDg2NDk5M30.glc1XNMQZubufve9xH80IZ6ksxAV3PYbc53zsr19bLk';
const supabase = createClient(supabaseUrl, supabaseKey);

async function check() {
  const { data, error } = await supabase.from('products').select('id, name, created_at').order('created_at', { ascending: false }).limit(5);
  console.log('Recent products:', data);
}
check();
