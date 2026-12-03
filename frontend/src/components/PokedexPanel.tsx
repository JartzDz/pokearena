import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api, errorMessage } from '../api'
import type { PickedPokemon, Pokemon } from '../types'

export default function PokedexPanel({
  team,
  onAdd,
}: {
  team: PickedPokemon[]
  onAdd: (pokemon: Pokemon) => void
}) {
  const [term, setTerm] = useState('')
  const [requested, setRequested] = useState('')
  // Solo consultamos Go cuando se envía el formulario.
  const query = useQuery({
    queryKey: ['pokemon', requested],
    queryFn: () => api.pokemon(requested),
    enabled: requested.length > 0,
    retry: false,
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setRequested(term.trim().toLowerCase())
  }
  return (
    <section className="panel pokedex-panel" aria-labelledby="pokedex-title">
      <header className="panel-heading">
        <h2 id="pokedex-title">Pokédex</h2>
      </header>
      <label className="search-label" htmlFor="pokemon-search">
        Nombre del Pokémon
      </label>
      <form className="search" onSubmit={submit}>
        <input
          id="pokemon-search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Ej. charizard"
          required
        />
        <button type="submit">Buscar</button>
      </form>
      <div className="result-zone" aria-live="polite">
        {query.isFetching && (
          <div className="skeleton-card">
            <p>Buscando Pokémon…</p>
            <div aria-hidden="true" />
            <span aria-hidden="true" />
          </div>
        )}
        {query.isError && (
          <p className="empty error-text">{errorMessage(query.error)}</p>
        )}
        {!requested && !query.data && (
          <div className="empty">
            <span className="radar" aria-hidden="true" />
            Busca un Pokémon para consultar sus estadísticas y añadirlo a tu
            equipo.
          </div>
        )}
        {query.data && (
          <PokemonCard
            pokemon={query.data}
            added={team.some((p) => p.id === query.data.id)}
            disabled={team.length >= 6}
            onAdd={() => onAdd(query.data)}
          />
        )}
      </div>
    </section>
  )
}

const statLabels: Record<keyof Pokemon['stats'], string> = {
  hp: 'HP',
  attack: 'ATA',
  defense: 'DEF',
  sp_attack: 'AT. ESP',
  sp_defense: 'DEF. ESP',
  speed: 'VEL',
}
function PokemonCard({
  pokemon,
  added,
  disabled,
  onAdd,
}: {
  pokemon: Pokemon
  added: boolean
  disabled: boolean
  onAdd: () => void
}) {
  const [failedSprite, setFailedSprite] = useState('')
  return (
    <article className="pokemon-card">
      <div className="pokemon-visual">
        <span className="dex-id">#{String(pokemon.id).padStart(3, '0')}</span>
        {pokemon.sprite && failedSprite !== pokemon.sprite ? (
          <img
            src={pokemon.sprite}
            alt={`Ilustración de ${pokemon.name}`}
            onError={() => setFailedSprite(pokemon.sprite)}
          />
        ) : (
          <span className="sprite-fallback">Imagen no disponible</span>
        )}
      </div>
      <div className="pokemon-info">
        <h3>{pokemon.name}</h3>
        <div className="badges">
          {pokemon.types.map((type) => (
            <span key={type} className={`type type-${type}`}>
              {type}
            </span>
          ))}
        </div>
        <dl className="stats">
          {Object.entries(pokemon.stats).map(([key, value]) => (
            <div key={key}>
              <dt>{statLabels[key as keyof Pokemon['stats']]}</dt>
              <dd>
                <span className="stat-track" aria-hidden="true">
                  <span
                    style={{ width: `${Math.min(Number(value) / 1.6, 100)}%` }}
                  />
                </span>
                <b>{value}</b>
              </dd>
            </div>
          ))}
        </dl>
        <button
          className="secondary wide"
          type="button"
          onClick={onAdd}
          disabled={added || disabled}
        >
          {added
            ? '✓ En el equipo'
            : disabled
              ? 'Equipo completo'
              : '+ Añadir al equipo'}
        </button>
      </div>
    </article>
  )
}
