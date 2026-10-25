# LifePredix Management & Workflow Automation Script
param (
    [Parameter(Position=0)]
    [ValidateSet("download", "build", "train", "evaluate", "score", "serve", "test", "frontend")]
    [string]$Command = "build",

    [Parameter(Position=1)]
    [string]$Arg = ""
)

$ErrorActionPreference = "Stop"

function Show-Header {
    param([string]$Title)
    Write-Host "`n========================================================" -ForegroundColor Cyan
    Write-Host " LifePredix: $Title" -ForegroundColor White
    Write-Host "========================================================`n" -ForegroundColor Cyan
}

switch ($Command) {
    "download" {
        Show-Header "Downloading Backblaze Drive Stats Quarterly Telemetry"
        if ($Arg) {
            python -m lifepredix.data.downloader $Arg
        } else {
            python -m lifepredix.data.downloader
        }
    }

    "build" {
        Show-Header "Converting Raw Telemetry to Partitioned Parquet & Inspecting Schema"
        if ($Arg) {
            python -m lifepredix.data.to_parquet $Arg
        } else {
            python -m lifepredix.data.to_parquet
        }
        python -m lifepredix.data.inspect
    }

    "train" {
        Show-Header "Training Baselines and LightGBM Classifiers on Temporal Splits"
        python -m lifepredix.models.train
    }

    "evaluate" {
        Show-Header "Running Held-Out Evaluation & Generating docs/EVALUATION.md"
        python -m lifepredix.evaluation.report
    }

    "score" {
        Show-Header "Running Batch Scoring Job for Fleet Telemetry"
        python -m lifepredix.jobs.batch_score
    }

    "serve" {
        Show-Header "Starting FastAPI Backend Server (http://localhost:8000)"
        uvicorn lifepredix.api.app:app --host 0.0.0.0 --port 8000 --reload
    }

    "frontend" {
        Show-Header "Starting React Frontend Dev Server (http://localhost:5173)"
        Set-Location frontend
        npm run dev
    }

    "test" {
        Show-Header "Executing Unit & Contract Test Suite"
        pytest tests -v
    }

    Default {
        Write-Host "Usage: .\run.ps1 [download|build|train|evaluate|score|serve|frontend|test]" -ForegroundColor Yellow
    }
}

