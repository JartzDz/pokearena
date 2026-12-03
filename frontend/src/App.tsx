import { FormEvent, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, errorMessage } from './api'
import type { Analysis, Battle, Pokemon, Team } from './types'

type PickedPokemon={id:number;name:string;sprite?:string;types?:string[]}

function AuthScreen({onAuthenticated}:{onAuthenticated:(username:string)=>void}){
  const [mode,setMode]=useState<'login'|'register'>('login');const [username,setUsername]=useState('');const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [error,setError]=useState('')
  const auth=useMutation({mutationFn:()=>mode==='login'?api.login(username,password):api.register(username,email,password),onSuccess:data=>{localStorage.setItem('pokearena_token',data.token);localStorage.setItem('pokearena_username',data.username);onAuthenticated(data.username)},onError:e=>setError(errorMessage(e))})
  const submit=(event:FormEvent)=>{event.preventDefault();setError('');auth.mutate()}
  return <main className="auth-shell"><section className="auth-card" aria-labelledby="auth-title"><div className="brand-mark" aria-hidden="true"><span/></div><h1 id="auth-title">Poké<span>Arena</span></h1><p className="muted">Inicia sesión para guardar tus equipos y simular batallas.</p>
    <div className="auth-tabs" role="group" aria-label="Tipo de acceso"><button className={mode==='login'?'active':''} aria-pressed={mode==='login'} onClick={()=>{setMode('login');setError('')}} type="button">Iniciar sesión</button><button className={mode==='register'?'active':''} aria-pressed={mode==='register'} onClick={()=>{setMode('register');setError('')}} type="button">Crear cuenta</button></div>
    <form onSubmit={submit} className="form-stack">{mode==='register'&&<label>Correo electrónico<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" required/></label>}<label>Nombre de entrenador<input value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" minLength={3} required/></label><label>Contraseña<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==='login'?'current-password':'new-password'} minLength={8} required/></label>{error&&<p className="error-banner" role="alert">{error}</p>}<button className="primary wide" disabled={auth.isPending}>{auth.isPending?'Conectando…':mode==='login'?'Entrar a la arena':'Registrar entrenador'}</button></form>
  </section></main>
}

function PokedexPanel({team,onAdd}:{team:PickedPokemon[];onAdd:(pokemon:Pokemon)=>void}){
  const [term,setTerm]=useState('');const [requested,setRequested]=useState('')
  const query=useQuery({queryKey:['pokemon',requested],queryFn:()=>api.pokemon(requested),enabled:requested.length>0,retry:false})
  const submit=(e:FormEvent)=>{e.preventDefault();setRequested(term.trim().toLowerCase())}
  return <section className="panel pokedex-panel" aria-labelledby="pokedex-title"><header className="panel-heading"><h2 id="pokedex-title">Pokédex</h2></header><label className="search-label" htmlFor="pokemon-search">Nombre del Pokémon</label><form className="search" onSubmit={submit}><input id="pokemon-search" value={term} onChange={e=>setTerm(e.target.value)} placeholder="Ej. charizard" required/><button type="submit">Buscar</button></form>
    <div className="result-zone" aria-live="polite">{query.isFetching&&<div className="skeleton-card"><p>Buscando Pokémon…</p><div aria-hidden="true"/><span aria-hidden="true"/></div>}{query.isError&&<p className="empty error-text">{errorMessage(query.error)}</p>}{!requested&&!query.data&&<div className="empty"><span className="radar" aria-hidden="true"/>Busca un Pokémon para consultar sus estadísticas y añadirlo a tu equipo.</div>}{query.data&&<PokemonCard pokemon={query.data} added={team.some(p=>p.id===query.data.id)} disabled={team.length>=6} onAdd={()=>onAdd(query.data)}/>}</div>
  </section>
}

const statLabels:Record<keyof Pokemon['stats'],string>={hp:'HP',attack:'ATA',defense:'DEF',sp_attack:'AT. ESP',sp_defense:'DEF. ESP',speed:'VEL'}
function PokemonCard({pokemon,added,disabled,onAdd}:{pokemon:Pokemon;added:boolean;disabled:boolean;onAdd:()=>void}){
  const [failedSprite, setFailedSprite] = useState('')
  return <article className="pokemon-card"><div className="pokemon-visual"><span className="dex-id">#{String(pokemon.id).padStart(3,'0')}</span>{pokemon.sprite && failedSprite !== pokemon.sprite ? (
    <img src={pokemon.sprite} alt={`Ilustración de ${pokemon.name}`} onError={() => setFailedSprite(pokemon.sprite)}/>
  ) : (
    <span className="sprite-fallback">Imagen no disponible</span>
  )}</div><div className="pokemon-info"><h3>{pokemon.name}</h3><div className="badges">{pokemon.types.map(type=><span key={type} className={`type type-${type}`}>{type}</span>)}</div><dl className="stats">{Object.entries(pokemon.stats).map(([key,value])=><div key={key}><dt>{statLabels[key as keyof Pokemon['stats']]}</dt><dd><span className="stat-track" aria-hidden="true"><span style={{width:`${Math.min(Number(value)/1.6,100)}%`}}/></span><b>{value}</b></dd></div>)}</dl><button className="secondary wide" type="button" onClick={onAdd} disabled={added||disabled}>{added?'✓ En el equipo':disabled?'Equipo completo':'+ Añadir al equipo'}</button></div></article>
}

function TeamPanel({picked,setPicked,onChooseRival}:{picked:PickedPokemon[];setPicked:(value:PickedPokemon[])=>void;onChooseRival:(names:string[])=>void}){
  const client=useQueryClient();const [name,setName]=useState('');const [message,setMessage]=useState('')
  const teams=useQuery({queryKey:['teams'],queryFn:api.teams})
  const create=useMutation({mutationFn:()=>api.createTeam(name,picked.map((p,index)=>({pokemonId:p.id,pokemonName:p.name,slot:index+1}))),onSuccess:()=>{setMessage('Equipo guardado correctamente.');setName('');void client.invalidateQueries({queryKey:['teams']})},onError:e=>setMessage(errorMessage(e))})
  const remove=useMutation({mutationFn:api.deleteTeam,onSuccess:()=>void client.invalidateQueries({queryKey:['teams']})})
  const load=(team:Team)=>{setPicked([...team.pokemons].sort((a,b)=>a.slot-b.slot).map(p=>({id:p.pokemonId,name:p.pokemonName})));setMessage(`Equipo ${team.name} cargado.`)}
  return <section className="panel team-panel" aria-labelledby="team-title"><header className="panel-heading"><h2 id="team-title">Tu equipo</h2><span className="slot-count" aria-label={`${picked.length} de 6 espacios ocupados`}>{picked.length}/6</span></header><div className="team-slots">{Array.from({length:6},(_,index)=>{const p=picked[index];return <div className={p?'slot filled':'slot'} key={p?.id??`slot-${index}`}><span className="slot-index">0{index+1}</span>{p?<><div className={p.sprite ? 'mini-ball' : 'mini-ball empty-ball'} aria-hidden="true">{p.sprite && <img src={p.sprite} alt=""/>}</div><strong>{p.name}</strong><button type="button" onClick={()=>setPicked(picked.filter(x=>x.id!==p.id))} aria-label={`Quitar a ${p.name}`}>×</button></>:<><div className="mini-ball empty-ball" aria-hidden="true"/><small>Vacío</small></>}</div>})}</div>
    <label className="team-name">Nombre del equipo<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} placeholder="Ej. Fuego cruzado"/></label><button className="primary wide" disabled={!name.trim()||picked.length===0||create.isPending} onClick={()=>{setMessage('');create.mutate()}}>{create.isPending?'Guardando…':'Guardar equipo'}</button><p className="status-line" aria-live="polite">{message}</p>
    <div className="saved"><div className="subheading"><h3>Equipos guardados</h3><span>{teams.data?.length??0}</span></div>{teams.isLoading&&<p className="muted">Cargando equipos…</p>}{teams.isError&&<p className="error-text">{errorMessage(teams.error)}</p>}{teams.data?.length===0&&<p className="muted">Tus equipos guardados aparecerán aquí.</p>}{teams.data?.map(team=><article className="saved-team" key={team.id}><button className="team-main" aria-label={`Cargar ${team.name}`} onClick={()=>load(team)}><strong>{team.name}</strong><span>{team.pokemons.map(p=>p.pokemonName).join(' · ')}</span></button><button className="icon-button" aria-label={`Usar ${team.name} como rival`} onClick={()=>onChooseRival(team.pokemons.map(p=>p.pokemonName))}>⚔</button><button className="icon-button danger" aria-label={`Eliminar ${team.name}`} onClick={()=>remove.mutate(team.id)}>×</button></article>)}</div>
  </section>
}

const randomPools=[['blastoise','venusaur','gengar'],['dragonite','lucario','lapras'],['alakazam','snorlax','gyarados'],['tyranitar','scizor','togekiss']]
function ArenaPanel({team,rival,setRival}:{team:PickedPokemon[];rival:string[];setRival:(names:string[])=>void}){
  const [analysis,setAnalysis]=useState<Analysis|null>(null);const [battle,setBattle]=useState<Battle|null>(null);const [visibleTurns,setVisibleTurns]=useState(0)
  const analyze=useMutation({mutationFn:()=>api.analyze(team.map(p=>p.name)),onSuccess:setAnalysis})
  const simulate=useMutation({mutationFn:()=>api.simulate(team.map(p=>p.name),rival),onSuccess:data=>{setBattle(data);setVisibleTurns(window.matchMedia('(prefers-reduced-motion: reduce)').matches?data.turns.length:1)}})
  useEffect(()=>{if(!battle||visibleTurns>=battle.turns.length)return;const timer=window.setTimeout(()=>setVisibleTurns(n=>n+1),500);return()=>window.clearTimeout(timer)},[battle,visibleTurns])
  const randomize=()=>setRival(randomPools[Math.floor(Math.random()*randomPools.length)]??randomPools[0]!)
  return <section className="panel arena-panel" aria-labelledby="arena-title"><header className="panel-heading"><h2 id="arena-title">Arena</h2></header>{!team.length&&<p className="arena-hint">Añade un Pokémon a tu equipo para habilitar el análisis y el combate.</p>}<div className="arena-block"><div className="subheading"><h3>Análisis táctico</h3></div><button className="secondary wide" disabled={!team.length||analyze.isPending} onClick={()=>analyze.mutate()}>{analyze.isPending?'Analizando…':'Analizar debilidades'}</button>{analyze.isError&&<p className="error-text" role="alert">{errorMessage(analyze.error)}</p>}{analysis&&<div className="analysis" aria-live="polite">{analysis.alerts.map(text=><p key={text}><b>!</b>{text}</p>)}{analysis.suggestions.map(text=><small key={text}>→ {text}</small>)}</div>}</div>
    <div className="arena-block"><div className="subheading"><h3>Combate</h3></div><div className="versus"><div><span>Tu equipo</span><strong>{team.length} Pokémon</strong></div><b>VS</b><div><span>Rival</span><strong>{rival.length} Pokémon</strong></div></div><div className="rival-list">{rival.map(name=><span key={name}>{name}</span>)}</div><button className="ghost wide" type="button" onClick={randomize}>↻ Generar rival aleatorio</button><button className="battle-button wide" disabled={!team.length||!rival.length||simulate.isPending} onClick={()=>simulate.mutate()}>{simulate.isPending?'Simulando…':'Simular batalla'}</button>{simulate.isError&&<p className="error-text" role="alert">{errorMessage(simulate.error)}</p>}
    {battle&&<div className="battle-console" aria-live="polite"><div className="console-bar"><b>Registro de combate</b></div><div className="console-lines">{battle.turns.slice(0,visibleTurns).map((turn,index)=><p key={`${index}-${turn}`}><i>{String(index+1).padStart(2,'0')}</i>{turn}</p>)}</div>{visibleTurns>=battle.turns.length&&<div className="winner"><span>Resultado</span><strong>{battle.winner==='Team A'?'¡Tu equipo gana!':battle.winner==='Team B'?'Gana el equipo rival':'Empate'}</strong><small>{battle.summary.teamARemaining} — {battle.summary.teamBRemaining}</small></div>}</div>}</div>
  </section>
}

function Dashboard({username,onLogout}:{username:string;onLogout:()=>void}){
  const [team,setTeam]=useState<PickedPokemon[]>([]);const [rival,setRival]=useState<string[]>(randomPools[0]!)
  const add=(pokemon:Pokemon)=>{if(team.length<6&&!team.some(p=>p.id===pokemon.id))setTeam([...team,{id:pokemon.id,name:pokemon.name,sprite:pokemon.sprite,types:pokemon.types}])}
  return <><header className="topbar"><a href="#main" className="logo"><span className="logo-ball" aria-hidden="true"/>Poké<b>Arena</b></a><div><span className="trainer">{username}</span><button className="logout" onClick={onLogout}>Salir</button></div></header><main id="main" className="dashboard"><div className="welcome"><h1>Prepara tu equipo</h1><p>Busca Pokémon, guarda tu equipo y ponlo a prueba en la arena.</p></div><div className="panel-grid"><PokedexPanel team={team} onAdd={add}/><TeamPanel picked={team} setPicked={setTeam} onChooseRival={setRival}/><ArenaPanel team={team} rival={rival} setRival={setRival}/></div></main></>
}

export default function App(){const [username,setUsername]=useState(()=>localStorage.getItem('pokearena_token')?localStorage.getItem('pokearena_username')??'trainer':'');const logout=()=>{localStorage.removeItem('pokearena_token');localStorage.removeItem('pokearena_username');setUsername('')};return username?<Dashboard username={username} onLogout={logout}/>:<AuthScreen onAuthenticated={setUsername}/>} 

