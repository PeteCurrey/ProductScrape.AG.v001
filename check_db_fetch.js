async function check() {
  const url = 'https://rswadrtxtbidaxzzrucb.supabase.co/rest/v1/products?select=id,name,supplier_url,created_at&order=created_at.desc&limit=10';
  const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJzd2FkcnR4dGJpZGF4enpydWNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyODg5OTMsImV4cCI6MjA5NDg2NDk5M30.glc1XNMQZubufve9xH80IZ6ksxAV3PYbc53zsr19bLk';
  
  const res = await fetch(url, {
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`
    }
  });
  
  const data = await res.json();
  console.log("Recent products in DB:", JSON.stringify(data, null, 2));
}
check();
