$ErrorActionPreference = 'Stop'

# Pin the upstream revision so the snapshot can be reproduced.
$revision = 'a0bad27a1c9d97667a3e7f863f55a6a557b1d6cb'
$source = "https://raw.githubusercontent.com/PokeAPI/pokeapi/$revision"

function Get-PokeApiTable([string]$name) {
    (Invoke-RestMethod "$source/data/v2/csv/$name.csv" -TimeoutSec 30) | ConvertFrom-Csv
}

$typeNames = @{}
Get-PokeApiTable types | ForEach-Object { $typeNames[$_.id] = $_.identifier }
$typesByPokemon = @{}
Get-PokeApiTable pokemon_types | Sort-Object { [int]$_.slot } | ForEach-Object {
    $typesByPokemon[$_.pokemon_id] += @($typeNames[$_.type_id])
}

$statNames = @{ '1' = 'hp'; '2' = 'attack'; '3' = 'defense'; '4' = 'sp_attack'; '5' = 'sp_defense'; '6' = 'speed' }
$statsByPokemon = @{}
Get-PokeApiTable pokemon_stats | ForEach-Object {
    if ($statNames.ContainsKey($_.stat_id)) {
        if (!$statsByPokemon.ContainsKey($_.pokemon_id)) {
            $statsByPokemon[$_.pokemon_id] = @{}
        }
        $statsByPokemon[$_.pokemon_id][$statNames[$_.stat_id]] = [int]$_.base_stat
    }
}

$catalog = @(Get-PokeApiTable pokemon | ForEach-Object {
    $types = $typesByPokemon[$_.id]
    $base = $statsByPokemon[$_.id]
    if ($types.Count -gt 0 -and $base.Count -eq 6) {
        [ordered]@{
            id = [int]$_.id
            name = $_.identifier
            sprite = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/$($_.id).png"
            types = @($types)
            stats = [ordered]@{
                hp = $base.hp
                attack = $base.attack
                defense = $base.defense
                sp_attack = $base.sp_attack
                sp_defense = $base.sp_defense
                speed = $base.speed
            }
        }
    }
})
if ($catalog.Count -lt 1000) { throw 'The upstream catalog is incomplete.' }

$utf8 = [System.Text.UTF8Encoding]::new($false)
$rows = $catalog | ForEach-Object { '  ' + (ConvertTo-Json -InputObject $_ -Depth 5 -Compress) }
[System.IO.File]::WriteAllText((Join-Path $PSScriptRoot 'pokemon.json'), "[`n" + ($rows -join ",`n") + "`n]`n", $utf8)
$license = Invoke-RestMethod "$source/LICENSE.md" -TimeoutSec 30
[System.IO.File]::WriteAllText((Join-Path $PSScriptRoot 'LICENSE-PokeAPI.txt'), $license, $utf8)
Write-Output "Catalog updated with $($catalog.Count) forms."
