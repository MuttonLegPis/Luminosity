// Vercel Serverless Function to securely serve public Supabase credentials
// Configured in your Vercel Dashboard under Settings -> Environment Variables
export default function handler(req, res) {
  // Allow caching for 60s
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  res.setHeader('Content-Type', 'application/json');

  const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  return res.status(200).json({
    supabaseUrl: supabaseUrl.trim(),
    supabaseAnonKey: supabaseAnonKey.trim(),
    configured: Boolean(supabaseUrl && supabaseAnonKey)
  });
}
