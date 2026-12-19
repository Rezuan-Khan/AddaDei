export default function handler(req, res) {
  const raw = req.headers['x-vercel-ip-country'];
  const country = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  res.setHeader('cache-control', 'no-store');
  res.status(200).json({ country });
}
