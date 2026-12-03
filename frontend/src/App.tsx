import { useState } from 'react'
import AuthScreen from './components/AuthScreen'
import PokedexPanel from './components/PokedexPanel'
import TeamPanel from './components/TeamPanel'
import ArenaPanel from './components/ArenaPanel'
import type { PickedPokemon, Pokemon } from './types'

const initialRival = ['blastoise', 'venusaur', 'gengar']

function Dashboard({
  username,
  onLogout,
}: {
  username: string
  onLogout: () => void
}) {
  const [team, setTeam] = useState<PickedPokemon[]>([])
  const [rival, setRival] = useState<string[]>(initialRival)
  function addPokemon(pokemon: Pokemon) {
    const alreadyOnTeam = team.some((member) => member.id === pokemon.id)
    if (team.length >= 6 || alreadyOnTeam) return

    const newMember = {
      id: pokemon.id,
      name: pokemon.name,
      sprite: pokemon.sprite,
    }
    setTeam([...team, newMember])
  }
  return (
    <>
      <header className="topbar">
        <a href="#main" className="logo">
          <span className="logo-ball" aria-hidden="true" />
          Poké<b>Arena</b>
        </a>
        <div>
          <span className="trainer">{username}</span>
          <button className="logout" onClick={onLogout}>
            Salir
          </button>
        </div>
      </header>
      <main id="main" className="dashboard">
        <div className="welcome">
          <h1>Prepara tu equipo</h1>
          <p>Busca Pokémon, guarda tu equipo y ponlo a prueba en la arena.</p>
        </div>
        <div className="panel-grid">
          <PokedexPanel team={team} onAdd={addPokemon} />
          <TeamPanel
            picked={team}
            setPicked={setTeam}
            onChooseRival={setRival}
          />
          <ArenaPanel team={team} rival={rival} setRival={setRival} />
        </div>
      </main>
    </>
  )
}

export default function App() {
  const [username, setUsername] = useState(() => {
    const savedToken = localStorage.getItem('pokearena_token')
    if (!savedToken) return ''
    return localStorage.getItem('pokearena_username') ?? 'trainer'
  })

  function logout() {
    localStorage.removeItem('pokearena_token')
    localStorage.removeItem('pokearena_username')
    setUsername('')
  }

  if (!username) return <AuthScreen onAuthenticated={setUsername} />
  return <Dashboard username={username} onLogout={logout} />
}
