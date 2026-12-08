$ErrorActionPreference = 'Continue'
$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')
$root = Split-Path $PSScriptRoot -Parent
$owner = (gh api user --jq .login).Trim()
$repo = 'journal'
gh repo view "$owner/$repo" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
  gh repo create "$owner/$repo" --public --description "Journal de trading en R (PWA)" | Out-Null
  Write-Host "Dépôt créé : $owner/$repo"
}
$tmp = Join-Path $env:TEMP 'jt-upload.json'
Get-ChildItem $root -Recurse -File | Where-Object { $_.FullName -notmatch '\\\.git\\' } | ForEach-Object {
  $rel = $_.FullName.Substring($root.Length + 1).Replace('\','/')
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($_.FullName))
  $sha = $null
  try { $sha = (gh api "repos/$owner/$repo/contents/$rel" --jq .sha 2>$null) } catch {}
  $body = @{ message = "Ajout $rel"; content = $b64; branch = 'main' }
  if ($sha) { $body.sha = $sha.Trim(); $body.message = "Mise à jour $rel" }
  [IO.File]::WriteAllText($tmp, ($body | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
  gh api -X PUT "repos/$owner/$repo/contents/$rel" --input $tmp | Out-Null
  Write-Host "OK $rel"
}
Remove-Item $tmp -ErrorAction SilentlyContinue
