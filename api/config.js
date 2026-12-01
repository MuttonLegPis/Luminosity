// Vercel Serverless Function to securely serve public Supabase credentials
// Pre-configured with your Supabase Project credentials for seamless deployment
module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://gtffdgujtkoqaprkohca.supabase.co';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0ZmZkZ3VqdGtvcWFwcmtvaGNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxODIwNzcsImV4cCI6MjEwNTc1ODA3N30.atwFY20fXNW3bOwEYp7DqmLghkVWfvGQNHcoDfPIIWc';

  return res.status(200).json({
    supabaseUrl: supabaseUrl.trim(),
    supabaseAnonKey: supabaseAnonKey.trim(),
    configured: true
  });
}
