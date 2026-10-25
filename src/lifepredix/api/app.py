"""FastAPI Application entrypoint with CORS configuration for localhost:5173."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from lifepredix.api.routes import router

app = FastAPI(
    title="LifePredix API",
    description="Fleet hard drive failure prediction and telemetry intelligence API.",
    version="0.1.0",
)

# Enable CORS for the React frontend development server
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/")
def root():
    return {
        "product": "LifePredix",
        "version": "0.1.0",
        "status": "online",
        "docs_url": "/docs",
    }

