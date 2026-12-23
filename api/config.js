// Vercel Serverless Function to serve environment-configured public Supabase & Web Push credentials
'use strict';

const { getVapidConfig } = require('./_lib/push');

module.exports = function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');

  if (req && req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({
      configured: false,
      error: 'Method not allowed.'
    });
  }

  const supabaseUrl = String(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = String(process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnonKey) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(500).json({
      configured: false,
      error: 'Supabase runtime environment variables are not configured.'
    });
  }

  const vapid = getVapidConfig();

  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate');
  return res.status(200).json({
    supabaseUrl: supabaseUrl,
    supabaseAnonKey: supabaseAnonKey,
    configured: true,
    vapidPublicKey: vapid.configured ? vapid.publicKey : '',
    pushConfigured: vapid.configured
  });
};
