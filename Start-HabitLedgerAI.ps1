# Start HabitLedger locally without putting the API key in shell history or a file.
$ErrorActionPreference = 'Stop'
$previous = $env:OPENAI_API_KEY
try {
    if (-not $previous) {
        $secret = Read-Host 'OpenAI API key (hidden)' -AsSecureString
        if ($secret.Length -eq 0) { throw 'An API key is required for this launcher.' }
        $env:OPENAI_API_KEY = [System.Net.NetworkCredential]::new('', $secret).Password.Trim()
    }
    dotnet run --project "$PSScriptRoot/backend" --launch-profile http
} finally {
    $env:OPENAI_API_KEY = $previous
    if ($secret) { $secret.Dispose() }
}
