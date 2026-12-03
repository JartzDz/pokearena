import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from '../api'
import type { PickedPokemon, Team } from '../types'

export default function TeamPanel({
  picked,
  setPicked,
  onChooseRival,
}: {
  picked: PickedPokemon[]
  setPicked: (value: PickedPokemon[]) => void
  onChooseRival: (names: string[]) => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const teams = useQuery({ queryKey: ['teams'], queryFn: api.teams })
  function saveTeam() {
    // Java recibe un número de posición que empieza en 1.
    const members = picked.map((pokemon, index) => ({
      pokemonId: pokemon.id,
      pokemonName: pokemon.name,
      slot: index + 1,
    }))
    return api.createTeam(name, members)
  }

  const create = useMutation({
    mutationFn: saveTeam,
    onSuccess: () => {
      setMessage('Equipo guardado correctamente.')
      setName('')
      void queryClient.invalidateQueries({ queryKey: ['teams'] })
    },
    onError: (e) => setMessage(errorMessage(e)),
  })
  const remove = useMutation({
    mutationFn: api.deleteTeam,
    onSuccess: () =>
      void queryClient.invalidateQueries({ queryKey: ['teams'] }),
  })
  const load = (team: Team) => {
    setPicked(
      [...team.pokemons]
        .sort((a, b) => a.slot - b.slot)
        .map((p) => ({ id: p.pokemonId, name: p.pokemonName })),
    )
    setMessage(`Equipo ${team.name} cargado.`)
  }
  return (
    <section className="panel team-panel" aria-labelledby="team-title">
      <header className="panel-heading">
        <h2 id="team-title">Tu equipo</h2>
        <span
          className="slot-count"
          aria-label={`${picked.length} de 6 espacios ocupados`}
        >
          {picked.length}/6
        </span>
      </header>
      <div className="team-slots">
        {Array.from({ length: 6 }, (_, index) => {
          const p = picked[index]
          return (
            <div
              className={p ? 'slot filled' : 'slot'}
              key={p?.id ?? `slot-${index}`}
            >
              <span className="slot-index">0{index + 1}</span>
              {p ? (
                <>
                  <div
                    className={p.sprite ? 'mini-ball' : 'mini-ball empty-ball'}
                    aria-hidden="true"
                  >
                    {p.sprite && <img src={p.sprite} alt="" />}
                  </div>
                  <strong>{p.name}</strong>
                  <button
                    type="button"
                    onClick={() =>
                      setPicked(picked.filter((x) => x.id !== p.id))
                    }
                    aria-label={`Quitar a ${p.name}`}
                  >
                    ×
                  </button>
                </>
              ) : (
                <>
                  <div className="mini-ball empty-ball" aria-hidden="true" />
                  <small>Vacío</small>
                </>
              )}
            </div>
          )
        })}
      </div>
      <label className="team-name">
        Nombre del equipo
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder="Ej. Fuego cruzado"
        />
      </label>
      <button
        className="primary wide"
        disabled={!name.trim() || picked.length === 0 || create.isPending}
        onClick={() => {
          setMessage('')
          create.mutate()
        }}
      >
        {create.isPending ? 'Guardando…' : 'Guardar equipo'}
      </button>
      <p className="status-line" aria-live="polite">
        {message}
      </p>
      <div className="saved">
        <div className="subheading">
          <h3>Equipos guardados</h3>
          <span>{teams.data?.length ?? 0}</span>
        </div>
        {teams.isLoading && <p className="muted">Cargando equipos…</p>}
        {teams.isError && (
          <p className="error-text">{errorMessage(teams.error)}</p>
        )}
        {teams.data?.length === 0 && (
          <p className="muted">Tus equipos guardados aparecerán aquí.</p>
        )}
        {teams.data?.map((team) => (
          <article className="saved-team" key={team.id}>
            <button
              className="team-main"
              aria-label={`Cargar ${team.name}`}
              onClick={() => load(team)}
            >
              <strong>{team.name}</strong>
              <span>{team.pokemons.map((p) => p.pokemonName).join(' · ')}</span>
            </button>
            <button
              className="icon-button"
              aria-label={`Usar ${team.name} como rival`}
              onClick={() =>
                onChooseRival(team.pokemons.map((p) => p.pokemonName))
              }
            >
              ⚔
            </button>
            <button
              className="icon-button danger"
              aria-label={`Eliminar ${team.name}`}
              onClick={() => remove.mutate(team.id)}
            >
              ×
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
