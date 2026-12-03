export type Stats = {
  hp: number
  attack: number
  defense: number
  sp_attack: number
  sp_defense: number
  speed: number
}
export type Pokemon = {
  id: number
  name: string
  sprite: string
  types: string[]
  stats: Stats
}
export type TeamPokemon = {
  pokemonId: number
  pokemonName: string
  slot: number
}
export type Team = { id: number; name: string; pokemons: TeamPokemon[] }
export type AuthResponse = { token: string; username: string }
export type Analysis = {
  weaknesses: Record<string, number>
  alerts: string[]
  suggestions: string[]
}
export type Battle = {
  winner: 'Team A' | 'Team B' | 'Draw'
  turns: string[]
  summary: { teamARemaining: number; teamBRemaining: number }
}

export type PickedPokemon = { id: number; name: string; sprite?: string }
