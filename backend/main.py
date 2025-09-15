from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import google.generativeai as genai
import os
from dotenv import load_dotenv

print(">>> Running FastAPI main.py <<<")

load_dotenv()
api_key = os.getenv("GEMINI_API_KEY")
model_name = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
if not api_key:
    print("[ERROR] GEMINI_API_KEY is not set. Create backend/.env with GEMINI_API_KEY=...")

genai.configure(api_key=api_key)

app = FastAPI()

# Enable CORS so React frontend can call /chat
origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Chat model (lazy init in case key missing)
model = None
chat = None
if api_key:
    try:
        model = genai.GenerativeModel(model_name)
        chat = model.start_chat(history=[])
        print(f"[INFO] Initialized model: {model_name}")
    except Exception as e:
        print(f"[ERROR] Failed to initialize model '{model_name}': {e}")

class ChatRequest(BaseModel):
    message: str

@app.get("/health")
def health():
    return {
        "ok": True,
        "has_api_key": bool(api_key),
        "model_initialized": bool(chat),
        "model": model_name,
    }

@app.get("/")
def root():
    return {"message": "FastAPI server is running 🚀"}

@app.post("/chat")
async def chat_api(req: ChatRequest):
    if not api_key:
        raise HTTPException(status_code=500, detail="Missing GEMINI_API_KEY on server")
    if not chat:
        raise HTTPException(status_code=500, detail=f"Model not initialized on server (model={model_name})")
    try:
        response = chat.send_message(req.message)
        return {"reply": response.text}
    except Exception as e:
        print(f"[ERROR] chat_api failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
