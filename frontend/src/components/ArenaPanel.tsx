import { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api, errorMessage } from '../api'
import type { Analysis, Battle, PickedPokemon } from '../types'

const presetRivals = [
  ['blastoise', 'venusaur', 'gengar'],
  ['dragonite', 'lucario', 'lapras'],
  ['alakazam', 'snorlax', 'gyarados'],
  ['tyranitar', 'scizor', 'togekiss'],
]
export default function ArenaPanel({
  team,
  rival,
  setRival,
}: {
  team: PickedPokemon[]
  rival: string[]
  setRival: (names: string[]) => void
}) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [battle, setBattle] = useState<Battle | null>(null)
  const [visibleTurns, setVisibleTurns] = useState(0)
  const analyze = useMutation({
    mutationFn: () => api.analyze(team.map((p) => p.name)),
    onSuccess: setAnalysis,
  })
  const simulate = useMutation({
    mutationFn: () =>
      api.simulate(
        team.map((p) => p.name),
        rival,
      ),
    onSuccess: (data) => {
      setBattle(data)
      setVisibleTurns(
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? data.turns.length
          : 1,
      )
    },
  })
  // Python devuelve todos los turnos. El navegador los muestra de uno en uno.
  useEffect(() => {
    if (!battle || visibleTurns >= battle.turns.length) return
    const timer = window.setTimeout(() => setVisibleTurns((n) => n + 1), 500)
    return () => window.clearTimeout(timer)
  }, [battle, visibleTurns])
  function chooseRandomRival() {
    const index = Math.floor(Math.random() * presetRivals.length)
    const selected = presetRivals[index]
    if (selected) setRival(selected)
  }
  return (
    <section className="panel arena-panel" aria-labelledby="arena-title">
      <header className="panel-heading">
        <h2 id="arena-title">Arena</h2>
      </header>
      {!team.length && (
        <p className="arena-hint">
          Añade un Pokémon a tu equipo para habilitar el análisis y el combate.
        </p>
      )}
      <div className="arena-block">
        <div className="subheading">
          <h3>Análisis táctico</h3>
        </div>
        <button
          className="secondary wide"
          disabled={!team.length || analyze.isPending}
          onClick={() => analyze.mutate()}
        >
          {analyze.isPending ? 'Analizando…' : 'Analizar debilidades'}
        </button>
        {analyze.isError && (
          <p className="error-text" role="alert">
            {errorMessage(analyze.error)}
          </p>
        )}
        {analysis && (
          <div className="analysis" aria-live="polite">
            {analysis.alerts.map((text) => (
              <p key={text}>
                <b>!</b>
                {text}
              </p>
            ))}
            {analysis.suggestions.map((text) => (
              <small key={text}>→ {text}</small>
            ))}
          </div>
        )}
      </div>
      <div className="arena-block">
        <div className="subheading">
          <h3>Combate</h3>
        </div>
        <div className="versus">
          <div>
            <span>Tu equipo</span>
            <strong>{team.length} Pokémon</strong>
          </div>
          <b>VS</b>
          <div>
            <span>Rival</span>
            <strong>{rival.length} Pokémon</strong>
          </div>
        </div>
        <div className="rival-list">
          {rival.map((name) => (
            <span key={name}>{name}</span>
          ))}
        </div>
        <button
          className="ghost wide"
          type="button"
          onClick={chooseRandomRival}
        >
          ↻ Generar rival aleatorio
        </button>
        <button
          className="battle-button wide"
          disabled={!team.length || !rival.length || simulate.isPending}
          onClick={() => simulate.mutate()}
        >
          {simulate.isPending ? 'Simulando…' : 'Simular batalla'}
        </button>
        {simulate.isError && (
          <p className="error-text" role="alert">
            {errorMessage(simulate.error)}
          </p>
        )}
        {battle && (
          <div className="battle-console" aria-live="polite">
            <div className="console-bar">
              <b>Registro de combate</b>
            </div>
            <div className="console-lines">
              {battle.turns.slice(0, visibleTurns).map((turn, index) => (
                <p key={`${index}-${turn}`}>
                  <i>{String(index + 1).padStart(2, '0')}</i>
                  {turn}
                </p>
              ))}
            </div>
            {visibleTurns >= battle.turns.length && (
              <div className="winner">
                <span>Resultado</span>
                <strong>
                  {battle.winner === 'Team A'
                    ? '¡Tu equipo gana!'
                    : battle.winner === 'Team B'
                      ? 'Gana el equipo rival'
                      : 'Empate'}
                </strong>
                <small>
                  {battle.summary.teamARemaining} —{' '}
                  {battle.summary.teamBRemaining}
                </small>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  )
}
