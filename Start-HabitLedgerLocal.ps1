# Local AI only. No service keys or hosted endpoints are used.
$ErrorActionPreference = 'Stop'
$model = 'qwen2.5:3b'
$url = 'http://127.0.0.1:11434'
try {
    $installed = Invoke-RestMethod -Uri "$url/api/tags" -TimeoutSec 5
} catch {
    throw 'Start Ollama for Windows, then run this launcher again. See https://ollama.com/download/windows'
}
if ($installed.models.name -notcontains $model) {
    throw "Download the local model first with: ollama pull $model"
}
$previous = @{}
$settings = @{
    RoutineAI__Endpoint = "$url/v1/chat/completions"
    RoutineAI__Model = $model
    RoutineAI__ApiKey = $null
    OPENAI_API_KEY = $null
}
try {
    foreach ($name in $settings.Keys) {
        $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $settings[$name], 'Process')
    }
    Write-Host "HabitLedger is using $model locally at $url"
    dotnet run --project "$PSScriptRoot/backend" --launch-profile http
} finally {
    foreach ($name in $previous.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process')
    }
}
