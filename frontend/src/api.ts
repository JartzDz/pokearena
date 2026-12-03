import axios, { AxiosError } from 'axios'
import type {
  Analysis,
  AuthResponse,
  Battle,
  Pokemon,
  Team,
  TeamPokemon,
} from './types'

const goApi = axios.create({
  baseURL: import.meta.env.VITE_GO_API_URL ?? 'http://localhost:8080',
})
const javaApi = axios.create({
  baseURL: import.meta.env.VITE_JAVA_API_URL ?? 'http://localhost:8081',
})
const pythonApi = axios.create({
  baseURL: import.meta.env.VITE_PYTHON_API_URL ?? 'http://localhost:8082',
})
for (const client of [goApi, javaApi, pythonApi])
  client.interceptors.request.use((config) => {
    const token = localStorage.getItem('pokearena_token')
    if (token) config.headers.Authorization = `Bearer ${token}`
    return config
  })

export const api = {
  register: async (username: string, email: string, password: string) =>
    (
      await javaApi.post<AuthResponse>('/api/auth/register', {
        username,
        email,
        password,
      })
    ).data,
  login: async (username: string, password: string) =>
    (
      await javaApi.post<AuthResponse>('/api/auth/login', {
        username,
        password,
      })
    ).data,
  pokemon: async (name: string) =>
    (await goApi.get<Pokemon>(`/api/pokemon/${encodeURIComponent(name)}`)).data,
  teams: async () => (await javaApi.get<Team[]>('/api/teams')).data,
  createTeam: async (name: string, pokemons: TeamPokemon[]) =>
    (await javaApi.post<Team>('/api/teams', { name, pokemons })).data,
  deleteTeam: async (id: number) => {
    await javaApi.delete(`/api/teams/${id}`)
  },
  analyze: async (pokemons: string[]) =>
    (await pythonApi.post<Analysis>('/api/battle/analyze', { pokemons })).data,
  simulate: async (teamA: string[], teamB: string[]) =>
    (await pythonApi.post<Battle>('/api/battle/simulate', { teamA, teamB }))
      .data,
}

export function errorMessage(error: unknown): string {
  if (error instanceof AxiosError) {
    const data: unknown = error.response?.data
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>
      const message = record.error ?? record.detail
      if (typeof message === 'string') return message
    }
    if (error.response?.status === 401)
      return 'Tu sesión expiró. Inicia sesión otra vez.'
  }
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.'
}
