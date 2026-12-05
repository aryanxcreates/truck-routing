function requireEnv(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See frontend/.env.example.`)
  return value
}

export const API_BASE_URL = requireEnv(
  'VITE_API_BASE_URL',
  import.meta.env.VITE_API_BASE_URL as string | undefined,
).replace(/\/$/, '')

export const MAPBOX_TOKEN = requireEnv(
  'VITE_MAPBOX_TOKEN',
  import.meta.env.VITE_MAPBOX_TOKEN as string | undefined,
)
