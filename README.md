# PokéArena

Monorepo de una arena Pokémon distribuida en tres APIs REST/JSON y un cliente React. Go actúa como gateway/cache de PokéAPI, Java administra identidad y equipos en el PostgreSQL de Supabase, y Python analiza tipos y simula combates por turnos.

## Arquitectura

| Componente | Puerto | Responsabilidad |
|---|---:|---|
| `service-go` | 8080 | Go con Fiber. Pokédex, caché y validación del JWT si se envía |
| `service-java` | 8081 | Spring Boot. Registro, login y gestión de equipos por entrenador |
| `service-python` | 8082 | FastAPI. Análisis y simulación protegidos por JWT |
| `frontend` | 5173 | React + Vite + TypeScript + Tailwind CSS |
| Supabase PostgreSQL | 5432 remoto | Persistencia de usuarios y equipos |

Los tres backends escriben en `./logs`, aceptan CORS solamente desde `http://localhost:5173` por defecto y comparten `JWT_SECRET`. Los logs rotan al llegar a 5 MB y conservan tres respaldos.

Spring Security comprueba la contraseña con BCrypt y Java emite el JWT firmado con HS256. Go lo valida con `golang-jwt` cuando se envía en la consulta a la Pokédex. Python lo exige y valida con PyJWT antes de llamar a la arena.

Los registros usan `slog` y Lumberjack en Go (`go-gateway.log`), SLF4J y Logback en Java (`java-teams.log`), y la biblioteca estándar `logging` con `RotatingFileHandler` en Python (`python-battle.log`).

## Cómo leer el código para explicarlo en clase

Empieza por el archivo que recibe cada acción. Luego sigue la llamada al siguiente servicio.

| Acción | Primer archivo para abrir | Qué puedes explicar |
|---|---|---|
| Buscar un Pokémon | `frontend/src/components/PokedexPanel.tsx` | Al enviar el formulario, React solicita un Pokémon por nombre y muestra el JSON que recibe. |
| Obtener sus estadísticas | `service-go/pokemon_handler.go` | Go revisa la caché, consulta PokéAPI y usa el catálogo solo si falla la consulta externa. |
| Registrar un entrenador | `service-java/src/main/java/com/pokearena/service/AuthService.java` | Java valida los datos, guarda un hash de la contraseña y genera un token para identificar al entrenador. |
| Guardar un equipo | `service-java/src/main/java/com/pokearena/controller/TeamController.java` | Cada Pokémon ocupa una posición. Java obtiene el dueño del token y guarda el equipo con JPA. |
| Simular una batalla | `service-python/app/battle.py` | Python ordena a los Pokémon por velocidad, calcula el daño, resta los puntos de vida y registra cada ataque. |

«React muestra los datos. Go consigue los Pokémon. Java guarda los entrenadores y equipos. Python aplica las reglas del combate».

## Configurar Supabase

1. Abre tu proyecto en Supabase y elige **Connect → Session pooler**. Copia el host y el usuario exactos que aparecen allí. [Guía de conexión de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres#shared-pooler-session-mode)
2. Ejecuta en **SQL Editor** el siguiente comando. Hibernate creará las tablas al arrancar Java. Mantén el esquema `pokearena` fuera de los esquemas expuestos por la Data API.

   ```sql
   CREATE SCHEMA IF NOT EXISTS pokearena;
   ```

3. Desde la raíz de PokéArena, crea el archivo local si todavía no existe.

   ```powershell
   if (!(Test-Path .env)) { Copy-Item .env.example .env }
   ```

   Abre `.env` y completa estos campos con los datos de tu proyecto. Usa la contraseña de PostgreSQL. Las comillas simples dejan el valor literal en Docker Compose.

   ```dotenv
   DB_URL='jdbc:postgresql://HOST_DEL_POOLER:5432/postgres?sslmode=require&currentSchema=pokearena'
   DB_USERNAME='postgres.REFERENCIA_DEL_PROYECTO'
   DB_PASSWORD='CONTRASEÑA_DE_POSTGRESQL'
   ```

   Solo Java recibe estas credenciales. El registro y el inicio de sesión siguen usando Spring y los JWT de PokéArena.

## Inicio rápido con Docker

Requisitos: Docker Desktop con Docker Compose v2.

```powershell
cd C:\Users\julil\Documents\PrograWeb\PracticaAPIS\pokearena
New-Item -ItemType Directory -Force logs
docker compose up --build
```

Abre <http://localhost:5173>. La primera construcción descarga las imágenes y dependencias, por lo que puede tardar varios minutos. Para ejecutar en segundo plano:

```powershell
docker compose up --build -d
docker compose ps
docker compose logs -f
```

Para detener los contenedores de la aplicación:

```powershell
docker compose down
```

Si ya ejecutaste la versión con PostgreSQL local, su contenedor puede seguir activo. Los datos de ese volumen requieren una migración explícita a Supabase.

## Ejecución manual

Requisitos: Go 1.22+, Java 21, Maven 3.9+, Python 3.11+ y Node 20+. Configura Supabase para persistir los datos o usa H2 en memoria omitiendo las variables `DB_*` al arrancar Java.

Desde la raíz, prepara logs y variables compartidas en PowerShell:

```powershell
New-Item -ItemType Directory -Force logs
$env:JWT_SECRET='change-this-development-secret-with-at-least-32-characters'
$env:FRONTEND_ORIGIN='http://localhost:5173'
```

Terminal 1 — Go:

```powershell
cd service-go
$env:PORT='8080'
$env:LOG_PATH='../logs/go-gateway.log'
go mod download
go run .
```

Terminal 2 — Java:

```powershell
cd service-java
$env:SERVER_PORT='8081'
$env:LOG_PATH='../logs/java-teams.log'
$env:DB_URL='jdbc:postgresql://HOST_DEL_POOLER:5432/postgres?sslmode=require&currentSchema=pokearena'
$env:DB_USERNAME='postgres.REFERENCIA_DEL_PROYECTO'
$env:DB_PASSWORD=[System.Net.NetworkCredential]::new('', (Read-Host 'Contraseña de PostgreSQL' -AsSecureString)).Password
mvn spring-boot:run
```

Terminal 3 — Python:

```powershell
cd service-python
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:PORT='8082'
$env:GO_SERVICE_URL='http://localhost:8080'
$env:LOG_PATH='../logs/python-battle.log'
uvicorn app.main:app --host 0.0.0.0 --port 8082 --reload
```

Terminal 4 — Frontend:

```powershell
cd frontend
npm install
$env:VITE_GO_API_URL='http://localhost:8080'
$env:VITE_JAVA_API_URL='http://localhost:8081'
$env:VITE_PYTHON_API_URL='http://localhost:8082'
npm run dev
```

## Verificación

Comprueba los servicios:

```powershell
Invoke-RestMethod http://localhost:8080/health
Invoke-RestMethod http://localhost:8081/health
Invoke-RestMethod http://localhost:8082/health
```

Registra un entrenador y guarda un equipo en la aplicación. En el SQL Editor de Supabase puedes confirmar que aparecen las tablas `pokearena.trainers`, `pokearena.teams` y `pokearena.team_pokemons`.

Después de usar la aplicación, inspecciona los archivos rotativos:

```powershell
Get-ChildItem .\logs
Get-Content .\logs\go-gateway.log -Tail 20
Get-Content .\logs\java-teams.log -Tail 20
Get-Content .\logs\python-battle.log -Tail 20
```

Cada entrada HTTP incluye fecha/hora, método, ruta, usuario, estado y latencia. También se puede verificar el proyecto por componente:

```powershell
cd service-go; go test ./...
cd ..\service-java; mvn test
cd ..\service-python; python -m compileall app
cd ..\frontend; npm run lint; npm run build
```

## Contratos principales

El servicio Go consulta PokéAPI en vivo y guarda las respuestas en memoria. Si el DNS habitual falla para `pokeapi.co`, usa Google Public DNS por HTTPS para resolver ese dominio y establece la conexión TLS con PokéAPI. Si la consulta en vivo falla, usa un catálogo generado a partir de los [datos oficiales de PokéAPI](https://github.com/PokeAPI/pokeapi/tree/a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb/data/v2/csv). La cabecera `X-Pokemon-Source` indica `api` para datos en vivo o cacheados y `catalog` para el respaldo local.

Para actualizar el catálogo, cambia la revisión en `service-go/catalog/update.ps1`, ejecuta el script y reconstruye `service-go`.

- `POST /api/auth/register` y `POST /api/auth/login` en `:8081` emiten `{ "token", "username" }`.
- `GET /api/pokemon/{name}` en `:8080` devuelve solamente identificación, sprite, tipos y seis estadísticas.
- `GET|POST|DELETE /api/teams` en `:8081` requiere `Authorization: Bearer <token>`.
- `POST /api/battle/analyze` y `/api/battle/simulate` en `:8082` requieren el mismo token.

No uses el secreto de ejemplo en producción. Sustitúyelo por un valor aleatorio de al menos 32 bytes y sirve los servicios detrás de HTTPS.
