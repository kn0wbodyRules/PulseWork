import { z } from 'zod'

const statusUrl = 'https://www.githubstatus.com/api/v2/status.json'
const responseSchema = z.object({
  page: z.object({ updated_at: z.iso.datetime({ offset: true }) }),
  status: z.object({
    indicator: z.enum(['none', 'minor', 'major', 'critical', 'maintenance']),
    description: z.string().trim().min(1).max(200),
  }),
})

export async function fetchGitHubStatus(signal) {
  const response = await fetch(statusUrl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
  })

  const mediaType = response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (!response.ok || mediaType !== 'application/json') {
    throw new Error('Unexpected status response')
  }

  const result = responseSchema.safeParse(await response.json())
  if (!result.success) throw new Error('Invalid status data')

  return { ...result.data.status, updatedAt: result.data.page.updated_at }
}
